import { getWorkflowFiles } from "./githubService.js";
import { callEngine } from "./engineService.js";
import { evaluateQualityGate } from "./qualityGateService.js";
import { publishCheck } from "./githubChecksService.js";

export async function processGithubEvent(event, payload) {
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

    if (!/^[a-f0-9]{40}$/i.test(commit || "")) {
        return { status: "INVALID_COMMIT" };
    }

    const workflows = await getWorkflowFiles(
        owner,
        repo,
        commit
    );

    let published = 0;

    for (const workflow of workflows) {
        if (workflow.commit !== commit) {
            throw new Error("Commit mismatch");
        }

        const evaluation = await callEngine(
            "POST",
            "/evaluate",
            { workflow: workflow.content }
        );

        const actionlint = await callEngine(
            "POST",
            "/validate/actionlint",
            { workflow: workflow.content }
        );

        const qualityGate = evaluateQualityGate(
            evaluation,
            actionlint
        );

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
        console.log("Commit:", commit);
        console.log("Decision:", qualityGate.decision);
        console.log("Check URL:", check.url);
    }

    return {
        status: published > 0
            ? "PROCESSED"
            : "NO_WORKFLOWS",
        published
    };
}
