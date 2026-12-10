export default function EvaluationResult({ result }) {
    if (!result) return null;

    const checks = [
        ["YAML Syntax", result.syntax?.valid],
        ["Workflow Structure", result.workflow?.valid],
        ["Security Policy", result.security?.valid],
        ["Functional Policy", result.functional_policy?.valid]
    ];

    const findings = [
        ...(result.syntax?.error ? [result.syntax.error] : []),
        ...(result.workflow?.issues || []),
        ...(result.security?.issues || []),
        ...(result.functional_policy?.issues || [])
    ];

    return (
        <section className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                    <p className="text-slate-400">Combined Policy Score</p>
                    <p className="mt-3 text-5xl font-bold text-blue-400">
                        {result.combined_score ?? "--"}
                        <span className="text-lg text-slate-500">/100</span>
                    </p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                    <p className="text-slate-400">Static Analysis Score</p>
                    <p className="mt-3 text-5xl font-bold text-violet-400">
                        {result.static_score ?? "--"}
                        <span className="text-lg text-slate-500">/100</span>
                    </p>
                </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="mb-4 text-lg font-semibold">
                    Validation Results
                </h3>

                {checks.map(([label, valid]) => (
                    <div
                        key={label}
                        className="flex justify-between border-b border-slate-800 py-3"
                    >
                        <span>{label}</span>

                        <span className={
                            valid === true
                                ? "text-emerald-400"
                                : valid === false
                                    ? "text-red-400"
                                    : "text-slate-400"
                        }>
                            {valid === true ? "PASSED" :
                             valid === false ? "FAILED" : "UNKNOWN"}
                        </span>
                    </div>
                ))}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="mb-4 text-lg font-semibold">
                    Evaluation Findings ({findings.length})
                </h3>

                {findings.map((issue, index) => (
                    <div
                        key={index}
                        className="mb-3 rounded-lg border border-slate-700 bg-slate-950 p-3"
                    >
                        <p className="text-sm text-amber-400">
                            {issue?.severity || "POLICY FINDING"}
                        </p>
                        <p className="mt-1 text-sm">
                            {typeof issue === "string"
                                ? issue
                                : issue?.message || JSON.stringify(issue)}
                        </p>
                    </div>
                ))}

                {!findings.length && (
                    <p className="text-emerald-400">
                        No findings detected by configured checks.
                    </p>
                )}
            </div>

            <p className="text-xs text-slate-500">
                Workflow execution verified:
                {result.execution_verified ? " Yes" : " No"}.
                Policy scores are not measured reliability probabilities.
            </p>
        </section>
    );
}
