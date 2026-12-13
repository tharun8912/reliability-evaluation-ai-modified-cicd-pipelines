import {
    evaluateRepositories
} from "../src/services/repositoryEvaluationService.js";

import {
    publishCheck
} from "../src/services/githubChecksService.js";

try {
    console.log("Starting PipeTrust AI repository scan...");

    const result = await evaluateRepositories();

    console.log("Repositories:", result.repositories_scanned);
    console.log("Workflows:", result.workflows_scanned);

    for (const report of result.reports) {
        if (report.status !== "EVALUATED" || !report.commit) {
            console.error("Incomplete evaluation:", report.workflow);
            process.exitCode = 1;
            continue;
        }

        const check = await publishCheck(report);

        console.log("\nRepository:", report.repository);
        console.log("Workflow:", report.workflow);
        console.log("Score:", report.quality_gate.score);
        console.log("Decision:", report.quality_gate.decision);
        console.log("GitHub conclusion:", check.conclusion);
        console.log("Check ID:", check.id);
        console.log("Check URL:", check.url);
    }

    console.log("\nGitHub Checks publishing completed.");

} catch (error) {
    console.error("Publishing failed.");
    console.error("Status:", error.status ?? "Local error");
    process.exitCode = 1;
}
