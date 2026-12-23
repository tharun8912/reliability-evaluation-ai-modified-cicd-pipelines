export function summarizeRepository(deliveries = []) {
    const completed = deliveries.filter(r => r.status === "COMPLETED" && Array.isArray(r.result?.results));
    const latest = completed[0];
    const workflows = latest?.result.results ?? [];
    const scoreRows = rows => rows.map(r => r.modifiedScore).filter(Number.isFinite);
    const minimumFor = rows => {
        const scores = scoreRows(rows);
        return scores.length ? Math.min(...scores) : null;
    };
    const findings = workflows.flatMap(w => (w.securityFindings ?? []).map(issue => ({
        path: w.path, ...issue
    })));
    const groups = findings.reduce((counts, issue) => {
        const key = String(issue.severity || "unspecified").toUpperCase();
        counts[key] = (counts[key] || 0) + 1;
        return counts;
    }, {});
    const comparison = completed.find(r => r.result.results.some(w =>
        Number.isFinite(w.originalScore) && Number.isFinite(w.modifiedScore)));
    const pairs = (comparison?.result.results ?? []).filter(w =>
        Number.isFinite(w.originalScore) && Number.isFinite(w.modifiedScore));
    const counts = ["PASS", "FAIL", "INCONCLUSIVE"].map(decision => ({
        decision, count: completed.filter(r => r.result.decision === decision).length
    }));
    const trend = [...completed].reverse().map(r => ({
        commit: r.commit?.slice(0, 7) || "Unknown",
        event: r.event,
        score: minimumFor(r.result.results)
    })).filter(r => Number.isFinite(r.score));
    return {
        latest, workflows, findings, groups, comparison, pairs, counts, trend,
        minimum: minimumFor(workflows)
    };
}
