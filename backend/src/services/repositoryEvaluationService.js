import {
    getRepositories,
    getWorkflowFiles
} from "./githubService.js";

import { callEngine } from "./engineService.js";

import {
    evaluateQualityGate
} from "./qualityGateService.js";

export async function evaluateRepositories() {
    const repositories = await getRepositories();
    const reports = [];

    for (const repo of repositories) {
        const workflows = await getWorkflowFiles(
            repo.owner.login,
            repo.name
        );

        for (const workflow of workflows) {
            try {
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

                reports.push({
                    repository: repo.full_name,
                    workflow: workflow.name,
                    path: workflow.path,
                    commit: workflow.commit,
                    status: "EVALUATED",
                    evaluation,
                    actionlint,
                    quality_gate: qualityGate
                });
            } catch {
                reports.push({
                    repository: repo.full_name,
                    workflow: workflow.name,
                    status: "ERROR",
                    quality_gate: {
                        decision: "INCONCLUSIVE",
                        deployment_authorized: false
                    }
                });
            }
        }
    }

    return {
        repositories_scanned: repositories.length,
        workflows_scanned: reports.length,
        passed: reports.filter(
            r => r.quality_gate.decision === "PASS"
        ).length,
        failed: reports.filter(
            r => r.quality_gate.decision === "FAIL"
        ).length,
        inconclusive: reports.filter(
            r => r.quality_gate.decision === "INCONCLUSIVE"
        ).length,
        reports
    };
}
