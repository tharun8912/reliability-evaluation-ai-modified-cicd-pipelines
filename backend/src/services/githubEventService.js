import { processPullRequest } from "./pullRequestService.js";
import { getWorkflowFiles } from "./githubService.js";
import { callEngine } from "./engineService.js";
import { evaluateQualityGate } from "./qualityGateService.js";
import { publishCheck } from "./githubChecksService.js";

const MAX_WORKFLOWS = 20;
const MAX_WORKFLOW_SIZE = 100000;
const EVALUATION_TIMEOUT = 30000;

export async function processGithubEvent(
    event,
    payload,
    options = {}
) {
    const signal = options.signal;

    signal?.throwIfAborted();

    if (event === "pull_request") {
        return processPullRequest(payload, options);
    }

    if (event !== "push") {
        return { status: "IGNORED" };
    }

    const owner = process.env.GITHUB_OWNER;
    const repo = process.env.GITHUB_REPO;
    const repository = `${owner}/${repo}`;

    if (
        payload.repository?.full_name !== repository ||
        String(payload.installation?.id) !==
            process.env.GITHUB_INSTALLATION_ID
    ) {
        return { status: "UNAUTHORIZED_REPOSITORY" };
    }

    if (
        payload.deleted ||
        payload.ref !==
            `refs/heads/${payload.repository.default_branch}`
    ) {
        return { status: "IGNORED" };
    }

    const commit = payload.after;

    if (
        typeof commit !== "string" ||
        !/^[a-f0-9]{40}$/i.test(commit)
    ) {
        return { status: "INVALID_COMMIT" };
    }

    const workflows = await getWorkflowFiles(
        owner,
        repo,
        commit
    );

    signal?.throwIfAborted();

    if (workflows.length > MAX_WORKFLOWS) {
        throw new Error("Workflow count limit exceeded");
    }

    for (const workflow of workflows) {
        if (workflow.commit !== commit) {
            throw new Error("Commit mismatch");
        }

        if (
            Buffer.byteLength(workflow.content, "utf8") >
            MAX_WORKFLOW_SIZE
        ) {
            throw new Error("Workflow size limit exceeded");
        }
    }

    let published = 0;

    for (const workflow of workflows) {
        signal?.throwIfAborted();

        const evaluation = await callEngine(
            "POST",
            "/evaluate",
            { workflow: workflow.content },
            {
                timeout: EVALUATION_TIMEOUT,
                signal
            }
        );

        signal?.throwIfAborted();

        const actionlint = await callEngine(
            "POST",
            "/validate/actionlint",
            { workflow: workflow.content },
            {
                timeout: EVALUATION_TIMEOUT,
                signal
            }
        );

        const qualityGate = evaluateQualityGate(
            evaluation,
            actionlint
        );

        signal?.throwIfAborted();

        if (options.beforePublish) {
            await options.beforePublish();
        }

        signal?.throwIfAborted();

        const check = await publishCheck({
            repository,
            workflow: workflow.name,
            path: workflow.path,
            commit,
            evaluation,
            actionlint,
            quality_gate: qualityGate
        });

        published++;

        console.log("Workflow:", workflow.name);
        console.log("Decision:", qualityGate.decision);
        console.log("Check URL:", check.url);

        signal?.throwIfAborted();
    }

    return {
        status: published > 0
            ? "PROCESSED"
            : "NO_WORKFLOWS",
        published
    };
}
