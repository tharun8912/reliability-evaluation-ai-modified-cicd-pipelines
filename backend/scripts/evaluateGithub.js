import {
    evaluateRepositories
} from "../src/services/repositoryEvaluationService.js";

try {
    console.log("Starting automatic repository evaluation...");

    const result = await evaluateRepositories();

    console.log(JSON.stringify(result, null, 2));

    if (result.reports.some(r => r.status === "ERROR")) {
        process.exitCode = 1;
    }
} catch (error) {
    console.error("Repository evaluation failed.");
    console.error("Status:", error.status ?? "Local error");
    process.exitCode = 1;
}
