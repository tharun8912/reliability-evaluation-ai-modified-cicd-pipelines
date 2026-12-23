import { authorizeRepository } from "./repositoryAuthorization.js";
import { getWorkflowFiles, createRepositoryClient } from "./githubService.js";
import { callEngine } from "./engineService.js";
import { evaluateQualityGate } from "./qualityGateService.js";
import { publishCheck } from "./githubChecksService.js";

export async function processPullRequest(payload, options = {}) {
    const access = await authorizeRepository(payload);
    const { owner, repo, repository } = access ?? {};
    const pr = payload.pull_request;
    const signal = options.signal;

    if (
        !repository ||
        pr?.head?.repo?.full_name !== repository ||
        pr?.base?.repo?.full_name !== repository ||
        pr?.base?.ref !== payload.repository.default_branch
    ) {
        throw new Error("Unauthorized pull request");
    }

    if (
        !/^[a-f0-9]{40}$/i.test(pr.head.sha || "") ||
        !/^[a-f0-9]{40}$/i.test(pr.base.sha || "")
    ) {
        throw new Error("Invalid commit");
    }

    signal?.throwIfAborted();

    const original = await getWorkflowFiles(owner, repo, pr.base.sha, access);
    const modified = await getWorkflowFiles(owner, repo, pr.head.sha, access);

    for (const [files, sha] of [
        [original, pr.base.sha],
        [modified, pr.head.sha]
    ]) {
        if (files.length > 20) {
            throw new Error("Workflow count limit exceeded");
        }

        for (const file of files) {
            if (
                file.commit !== sha ||
                Buffer.byteLength(file.content, "utf8") > 100000
            ) {
                throw new Error("Invalid workflow snapshot");
            }
        }
    }

    const before = new Map(original.map(w => [w.path, w]));
    const after = new Map(modified.map(w => [w.path, w]));
    const paths = new Set([...before.keys(), ...after.keys()]);
    const results = [];

    async function evaluate(file) {
        signal?.throwIfAborted();

        const evaluation = await callEngine(
            "POST", "/evaluate",
            { workflow: file.content },
            { timeout: 30000, signal }
        );

        const actionlint = await callEngine(
            "POST", "/validate/actionlint",
            { workflow: file.content },
            { timeout: 30000, signal }
        );

        return {
            evaluation,
            actionlint,
            gate: evaluateQualityGate(evaluation, actionlint)
        };
    }

    for (const path of paths) {
        const oldFile = before.get(path);
        const newFile = after.get(path);

        if (!newFile) {
            results.push({
                path,
                change: "REMOVED",
                decision: "FAIL",
                reason: "Existing workflow removed"
            });
            continue;
        }

        const current = await evaluate(newFile);

        const previous = oldFile
            ? oldFile.content === newFile.content
                ? current
                : await evaluate(oldFile)
            : null;

        const oldScore = previous?.gate.score ?? null;
        const newScore = current.gate.score ?? null;

        const delta =
            Number.isFinite(oldScore) && Number.isFinite(newScore)
                ? newScore - oldScore
                : null;

        const regression = delta !== null && delta < 0;

        const decision =
            regression || current.gate.decision === "FAIL"
                ? "FAIL"
                : current.gate.decision === "PASS" &&
                  (!oldFile || delta !== null)
                    ? "PASS"
                    : "INCONCLUSIVE";

        results.push({
            path,
            change: !oldFile ? "ADDED" :
                oldFile.content === newFile.content
                    ? "UNCHANGED" : "MODIFIED",
            originalScore: oldScore,
            modifiedScore: newScore,
            scoreDifference: delta,
            regression,
            decision,
            failures: current.gate.failures ?? [],
            securityFindings: current.evaluation?.security?.issues ?? [],
            originalFunctionalFindings: previous?.evaluation?.functional_policy?.issues ?? null,
            modifiedFunctionalFindings: current.evaluation?.functional_policy?.issues ?? null,
            originalSecurityFindings: previous?.evaluation?.security?.issues ?? null,
            runtimeVerified: false
        });
    }

    const decision =
        results.length === 0 ||
        results.some(r => r.decision === "FAIL")
            ? "FAIL"
            : results.some(r => r.decision === "INCONCLUSIVE")
                ? "INCONCLUSIVE"
                : "PASS";

    const scores = results
        .map(r => r.modifiedScore)
        .filter(Number.isFinite);

    const score = scores.length
        ? Math.min(...scores)
        : null;

    signal?.throwIfAborted();

    if (options.beforePublish) {
        await options.beforePublish();
    }

    signal?.throwIfAborted();

    if (!Number.isSafeInteger(payload.number) || payload.number < 1) {
        throw new Error("Invalid pull request number");
    }

    const github = await createRepositoryClient(access, repository);

    const { data: latest } = await github.rest.pulls.get({
        owner,
        repo,
        pull_number: payload.number
    });

    signal?.throwIfAborted();

    if (
        latest.state !== "open" ||
        latest.head.sha !== pr.head.sha ||
        latest.base.sha !== pr.base.sha ||
        latest.base.ref !== pr.base.ref ||
        latest.head.repo?.full_name !== repository ||
        latest.base.repo?.full_name !== repository
    ) {
        return {
            status: "STALE_PULL_REQUEST",
            published: 0,
            pullRequest: payload.number
        };
    }

    const check = await publishCheck({
        repository,
        workflow: "quality-gate",
        path: `pull-request/${payload.number}`,
        commit: pr.head.sha,
        evaluation: {
            security: {
                issues: results.flatMap(r => r.securityFindings ?? [])
            }
        },
        regression_results: results,
        quality_gate: {
            decision,
            score,
            execution_verified: false,
            deployment_authorized: false
        }
    }, access);

    console.log("Pull request:", payload.number);
    console.log("Regression gate:", decision);
    console.log("Check URL:", check.url);

    return {
        status: "PROCESSED",
        published: 1,
        pullRequest: payload.number,
        baseCommit: pr.base.sha,
        headCommit: pr.head.sha,
        decision,
        results
    };
}
