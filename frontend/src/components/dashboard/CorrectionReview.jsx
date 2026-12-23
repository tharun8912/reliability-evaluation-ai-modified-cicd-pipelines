import { useMemo } from "react";
import { analyzeCorrection } from "./correctionReview.mjs";
export default function CorrectionReview({ preview }) {
    const analysis = useMemo(
        () => analyzeCorrection(
            preview.originalWorkflow,
            preview.proposedWorkflow
        ),
        [preview.originalWorkflow, preview.proposedWorkflow]
    );
    const resolved = (preview.originalFailures || [])
        .filter(failure =>
            !(preview.modifiedFailures || []).includes(failure)
        );
    if (!analysis) {
        return (
            <p className="text-amber-400 text-sm">
                Workflow is too large for inline diff.
                Review both YAML files below.
            </p>
        );
    }
    return (
        <div className="space-y-5">
            <section className="rounded-xl border border-slate-800 bg-slate-950 p-5">
                <h3 className="text-xl font-bold mb-4">
                    Root-Cause Analysis
                </h3>
                {analysis.pins.map(pin => (
                    <div
                        key={pin.oldLine}
                        className="mb-4 rounded-lg border border-slate-800 p-4 space-y-2"
                    >
                        <p className="font-semibold text-blue-400">
                            {pin.action}
                        </p>
                        <p className="text-sm text-slate-400">
                            Original line {pin.oldLine}
                        </p>
                        <p className="text-sm text-red-300">
                            Problem: Action uses a movable version reference.
                        </p>
                        <p className="text-sm text-emerald-400">
                            Correction: Reference replaced with a full commit SHA.
                        </p>
                        <p className="text-sm text-slate-400">
                            Benefit: Prevents unexpected changes caused by a
                            moved version tag.
                        </p>
                        <code className="block text-xs text-slate-300 break-all">
                            {pin.action}@{pin.before}
                            {" → "}
                            {pin.action}@{pin.after}
                        </code>
                    </div>
                ))}
                {!analysis.pins.length && (
                    <p className="text-slate-400 text-sm">
                        No recognized tag-to-SHA changes.
                        Review the other modifications in the diff.
                    </p>
                )}
                {resolved.length > 0 && (
                    <div className="mt-4 text-sm text-emerald-400">
                        <p className="font-semibold">
                            Failures no longer reported by validators
                        </p>
                        {resolved.map(failure => (
                            <p className="mt-1" key={failure}>
                                {failure}
                            </p>
                        ))}
                    </div>
                )}
            </section>
            <section className="rounded-xl border border-slate-800 bg-slate-950 p-5">
                <h3 className="text-xl font-bold mb-3">
                    Workflow Code Changes
                </h3>
                <div className="flex gap-5 mb-4 text-sm">
                    <span className="text-emerald-400">
                        +{analysis.added} lines added
                    </span>
                    <span className="text-red-400">
                        -{analysis.removed} lines removed
                    </span>
                </div>
                <div className="max-h-96 overflow-auto rounded-lg border border-slate-800 font-mono text-xs">
                    {analysis.rows.slice(0, 500).map((row, index) => (
                        <div
                            key={index}
                            className={
                                "flex min-w-max py-1 " +
                                (
                                    row.type === "added"
                                    ? "bg-emerald-950 text-emerald-300"
                                    : row.type === "removed"
                                    ? "bg-red-950 text-red-300"
                                    : "text-slate-400"
                                )
                            }
                        >
                            <span className="w-12 shrink-0 px-2 text-right">
                                {row.old || ""}
                            </span>
                            <span className="w-12 shrink-0 px-2 text-right">
                                {row.next || ""}
                            </span>
                            <span className="w-6 shrink-0 text-center">
                                {row.type === "added" ? "+" :
                                 row.type === "removed" ? "-" : ""}
                            </span>
                            <span className="whitespace-pre pr-4">
                                {row.type === "gap" ? "..." : row.text}
                            </span>
                        </div>
                    ))}
                </div>
                {analysis.rows.length > 500 && (
                    <p className="mt-2 text-xs text-slate-400">
                        Diff preview limited to 500 lines.
                        Review the complete YAML below.
                    </p>
                )}
                {analysis.added === 0 && analysis.removed === 0 && (
                    <p className="text-sm text-slate-400">
                        No textual changes detected.
                    </p>
                )}
            </section>
            <section className="rounded-xl border border-slate-800 bg-slate-950 p-5 space-y-3">
                <h3 className="text-xl font-bold">
                    Change Impact Analysis
                </h3>
                <p className="text-sm text-slate-300">
                    Policy score: {preview.report.originalScore}
                    {" → "}
                    {preview.report.modifiedScore}
                </p>
                <p className="text-sm text-slate-300">
                    Quality gate: {preview.report.originalGate}
                    {" → "}
                    {preview.report.modifiedGate}
                </p>
                {analysis.pinOnly ? (
                    <p className="text-sm text-emerald-400">
                        Only action reference text changed.
                        Other workflow lines were preserved.
                    </p>
                ) : (
                    <p className="text-sm text-amber-400">
                        Additional workflow lines changed.
                        Review job steps, permissions and test behavior.
                    </p>
                )}
                <p className="text-sm text-slate-400">
                    Runtime impact: not verified.
                    Execute workflow tests before merging.
                </p>
                <p className="text-sm text-blue-300">
                    Repository status: proposal only.
                    GitHub workflow files remain unchanged.
                </p>
            </section>
        </div>
    );
}
