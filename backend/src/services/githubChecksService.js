import { createGitHubClient } from "./githubService.js";

export async function publishCheck(report) {
    const github = createGitHubClient();

    const [owner, repo] = report.repository.split("/");

    const gate = report.quality_gate;

    const conclusion =
        gate.decision === "PASS" ? "success" :
        gate.decision === "FAIL" ? "failure" :
        "action_required";

    const findings = report.evaluation?.security?.issues ?? [];

    const summary = [
        `Workflow: ${report.workflow}`,
        `Policy score: ${gate.score ?? "Unavailable"}/100`,
        `Quality gate: ${gate.decision}`,
        `Security findings: ${findings.length}`,
        "",
        ...findings.map(
            issue => `- ${issue.severity}: ${issue.message}`
        ),
        "",
        "Runtime execution is not verified.",
        "This check evaluates configured workflow policies."
    ].join("\n");

    const { data } = await github.rest.checks.create({
        owner,
        repo,
        name: `PipeTrust AI / ${report.workflow}`,
        head_sha: report.commit,
        status: "completed",
        conclusion,
        output: {
            title: `PipeTrust AI: ${gate.decision}`,
            summary
        }
    });

    return {
        id: data.id,
        conclusion: data.conclusion,
        url: data.html_url
    };
}
