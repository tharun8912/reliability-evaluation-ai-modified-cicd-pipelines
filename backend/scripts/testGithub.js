import {
    getRepositories,
    getWorkflowFiles
} from "../src/services/githubService.js";

try {
    console.log("Connecting to GitHub...");

    const repositories = await getRepositories();

    console.log("Connected repositories:", repositories.length);

    for (const repo of repositories) {
        console.log("\nRepository:", repo.full_name);

        const workflows = await getWorkflowFiles(
            repo.owner.login,
            repo.name
        );

        console.log("Workflows found:", workflows.length);

        for (const workflow of workflows) {
            console.log("Workflow:", workflow.name);
            console.log("Path:", workflow.path);
            console.log("YAML characters:", workflow.content.length);
        }
    }

    console.log("\nGitHub integration test completed.");
} catch (error) {
    console.error("GitHub connection failed.");
    console.error("Status:", error.status ?? "Local error");
    process.exitCode = 1;
}
