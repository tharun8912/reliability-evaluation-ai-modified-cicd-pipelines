export function evaluateQualityGate(evaluation, actionlint) {
    const failures = [];

    if (evaluation.syntax?.valid !== true) {
        failures.push("YAML syntax validation failed");
    }

    if (evaluation.workflow?.valid !== true) {
        failures.push("Workflow structure validation failed");
    }

    if (evaluation.security?.valid !== true) {
        failures.push("Security policy validation failed");
    }

    if (evaluation.functional_policy?.valid !== true) {
        failures.push("Functional policy validation failed");
    }

    const score = evaluation.combined_score;

    if (!Number.isFinite(score) || score < 90) {
        failures.push("Policy score below required threshold");
    }

    if (actionlint?.valid === false) {
        failures.push("Actionlint validation failed");
    }

    const unavailable = actionlint?.valid !== true &&
                        actionlint?.valid !== false;

    const decision = failures.length > 0
        ? "FAIL"
        : unavailable
            ? "INCONCLUSIVE"
            : "PASS";

    return {
        decision,
        score,
        minimum_score: 90,
        policy_gate_passed: decision === "PASS",
        deployment_authorized: false,
        execution_verified:
            evaluation.execution_verified === true,
        failures,
        analyzer_unavailable: unavailable
    };
}
