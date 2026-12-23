import crypto from "node:crypto";
import { createRepositoryClient } from "./githubService.js";

export function getCheckIdentifier(report) {
    return "pipetrust-v1-" + crypto
        .createHash("sha256")
        .update(JSON.stringify([
            report.repository.toLowerCase(),
            report.commit.toLowerCase(),
            report.path || `.github/workflows/${report.workflow}`
        ]))
        .digest("hex");
}

export async function publishCheck(report, access = null) {
    const github = await createRepositoryClient(access, report.repository);
    const [owner, repo] = report.repository.split("/");
    const gate = report.quality_gate;

    const externalId = getCheckIdentifier(report);
    const checkName = `PipeTrust AI / ${report.workflow}`;

    const conclusion =
        gate.decision === "PASS" ? "success" :
        gate.decision === "FAIL" ? "failure" :
        "action_required";

    const findings =
        report.evaluation?.security?.issues ?? [];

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
        ...(report.regression_results ?? []).map(r =>
        `${r.path}: ${r.change} | ${r.originalScore ?? "N/A"} -> ${r.modifiedScore ?? "N/A"} | ${r.decision}`
    ),
    "",
    "### Detailed change impact",
        ...(report.regression_results ?? []).flatMap(r => [
            `Workflow: ${r.path}`,
            `Change: ${r.change}`,
            `Decision: ${r.decision}`,
            ...(r.reason ? [`Reason: ${r.reason}`] : []),
            ...(r.failures ?? []).map(f => `Policy failure: ${typeof f === "string" ? f : JSON.stringify(f)}`),
            ...(r.modifiedFunctionalFindings ?? []).map(f => `Functional finding: ${typeof f === "string" ? f : JSON.stringify(f)}`),
            ""
        ]),
        "### Recommended actions",
        "Review failed policy checks, restore required tests and resolve security findings before merging.",
        "Runtime execution is not verified.",
        "This check evaluates configured workflow policies."
    ].join("\n");

    const checks = [];

    for (let page = 1; page <= 100; page++) {
        const { data } = await github.rest.checks.listForRef({
            owner,
            repo,
            ref: report.commit,
            app_id: Number(process.env.GITHUB_APP_ID),
            filter: "all",
            per_page: 100,
            page
        });

        checks.push(...data.check_runs);

        if (data.check_runs.length < 100) {
            break;
        }

        if (page === 100) {
            throw new Error("Check listing limit exceeded");
        }
    }

    const ownedChecks = checks.filter(check =>
        String(check.app?.id) === process.env.GITHUB_APP_ID &&
        check.head_sha === report.commit
    );

    const existing =
        ownedChecks.find(check =>
            check.external_id === externalId
        ) ||
        ownedChecks.find(check =>
            check.name === checkName &&
            !check.external_id
        );

    const details = {
        name: checkName,
        external_id: externalId,
        status: "completed",
        conclusion,
        completed_at: new Date().toISOString(),
        output: {
            title: `PipeTrust AI: ${gate.decision}`,
            summary
        }
    };

    let data;
    let operation;

    if (existing) {
        const response = await github.rest.checks.update({
            owner,
            repo,
            check_run_id: existing.id,
            ...details
        });

        data = response.data;
        operation = "UPDATED";

    } else {
        const response = await github.rest.checks.create({
            owner,
            repo,
            head_sha: report.commit,
            ...details
        });

        data = response.data;
        operation = "CREATED";
    }

    console.log("GitHub check operation:", operation);

    return {
        id: data.id,
        conclusion: data.conclusion,
        url: data.html_url,
        external_id: externalId,
        operation
    };
}

