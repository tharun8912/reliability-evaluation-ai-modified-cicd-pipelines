import { getWorkflowFiles } from "./githubService.js";
import { callEngine } from "./engineService.js";
import { evaluateQualityGate } from "./qualityGateService.js";
import { publishCheck } from "./githubChecksService.js";

export async function processPullRequest(payload, options = {}) {
    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;
    const repository = `${owner}/${repo}`;
    const pr = payload.pull_request;
    const signal = options.signal;

    if (
        payload.repository?.full_name !== repository ||
        String(payload.installation?.id) !== process.env.GITHUB_INSTALLATION_ID ||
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

    const original = await getWorkflowFiles(owner, repo, pr.base.sha);
    const modified = await getWorkflowFiles(owner, repo, pr.head.sha);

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
            failures: current.gate.failures ?? []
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

    const check = await publishCheck({
        repository,
        workflow: "quality-gate",
        path: `pull-request/${payload.number}/${pr.base.sha}`,
        commit: pr.head.sha,
        evaluation: {},
        regression_results: results,
        quality_gate: {
            decision,
            score,
            execution_verified: false,
            deployment_authorized: false
        }
    });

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
