import { useState, useEffect, useRef } from "react";
import { FlaskConical, LoaderCircle } from "lucide-react";
function findings(evaluation) {
    const issues = evaluation?.security?.issues;
    return Array.isArray(issues) ? issues : null;
}
function canonical(value) {
    if (Array.isArray(value)) {
        return value.map(canonical);
    }
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.keys(value).sort().map(key =>
                [key, canonical(value[key])]
            )
        );
    }
    return value;
}
function difference(left, right) {
    const remaining = right.map(item =>
        JSON.stringify(canonical(item))
    );
    return left.filter(item => {
        const index = remaining.indexOf(
            JSON.stringify(canonical(item))
        );
        if (index === -1) return true;
        remaining.splice(index, 1);
        return false;
    });
}
function FindingList({ title, items, color }) {
    return (
        <div className="rounded-lg border border-slate-800 p-4">
            <h4 className={`font-semibold ${color}`}>
                {title}: {items === null ? "Unverified" : items.length}
            </h4>
            {items?.length === 0 &&
                <p className="mt-2 text-sm text-slate-400">None detected</p>}
            {items?.map((item, index) => (
                <pre key={index}
                    className="mt-2 whitespace-pre-wrap break-words text-xs text-slate-300">
                    {typeof item === "string"
                        ? item
                        : JSON.stringify(item, null, 2)}
                </pre>
            ))}
        </div>
    );
}
export default function WhatIfSimulation({ original, modified }) {
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const active = useRef(null);
    useEffect(() => {
        setResult(null);
        setError("");
        setBusy(false);
        return () => active.current?.abort();
    }, [original, modified]);
    async function simulate() {
        if (busy || !original?.trim() || !modified?.trim()) return;
        const controller = new AbortController();
        active.current = controller;
        setBusy(true);
        setError("");
        setResult(null);
        try {
            const response = await fetch("/api/pipelines/simulate", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ original, modified }),
                signal: controller.signal
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Simulation failed");
            }
            if (!Number.isFinite(data.original?.combined_score) ||
                !Number.isFinite(data.modified?.combined_score)) {
                throw new Error("Incomplete evaluation response");
            }
            if (!controller.signal.aborted) setResult(data);
        } catch (err) {
            if (!controller.signal.aborted) setError(err.message);
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }
    const before = result?.original?.combined_score;
    const after = result?.modified?.combined_score;
    const delta = result ? Math.round((after - before) * 100) / 100 : null;
    const oldIssues = findings(result?.original);
    const newIssues = findings(result?.modified);
    const introduced = oldIssues && newIssues
        ? difference(newIssues, oldIssues) : null;
    const resolved = oldIssues && newIssues
        ? difference(oldIssues, newIssues) : null;
    const outcome = result && (result.original?.syntax?.valid !== true || result.modified?.syntax?.valid !== true || result.original?.workflow?.valid !== true || result.modified?.workflow?.valid !== true) ? "INVALID INPUT" : delta === null ? "Not evaluated" :
        delta > 0 ? "IMPROVED" :
        delta < 0 ? "REGRESSION" : "UNCHANGED";
    return (
        <section className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h3 className="flex items-center gap-2 text-xl font-semibold">
                <FlaskConical className="text-blue-400" />
                What-if Simulation
            </h3>
            <p className="text-sm text-slate-400">
                Evaluate proposed workflow changes without committing
                files or saving a comparison report.
            </p>
            <button
                type="button"
                disabled={busy || !original?.trim() || !modified?.trim()}
                onClick={simulate}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-medium hover:bg-blue-500 disabled:opacity-50"
            >
                {busy && <LoaderCircle size={18} className="animate-spin" />}
                {busy ? "Simulating..." : "Run What-if Simulation"}
            </button>
            {error && <p role="alert" className="text-red-400">{error}</p>}
            {result && <>
                <div className="grid gap-3 sm:grid-cols-3">
                    {[
                        ["Original policy score", before],
                        ["Simulated policy score", after],
                        ["Score difference", delta > 0 ? "+" + delta : delta]
                    ].map(([label, value]) => (
                        <div key={label} className="rounded-lg border border-slate-800 p-4">
                            <p className="text-sm text-slate-400">{label}</p>
                            <p className="mt-2 text-3xl font-bold">{value}</p>
                        </div>
                    ))}
                </div>
                {[["Original", before], ["Simulated", after]].map(([label, score]) => (
                    <div key={label} className="space-y-1">
                        <div className="flex justify-between text-sm">
                            <span>{label}</span>
                            <span>{score}/100</span>
                        </div>
                        <div className="h-3 rounded bg-slate-800">
                            <div className="h-3 rounded bg-blue-500"
                                style={{ width: Math.max(0, Math.min(100, score)) + "%" }} />
                        </div>
                    </div>
                ))}
                <p className={delta < 0 ? "text-red-400" :
                    delta > 0 ? "text-emerald-400" : "text-slate-300"}>
                    Policy score outcome: {outcome}
                </p>
                <div className="grid gap-3 xl:grid-cols-2">
                    <FindingList title="Introduced security findings"
                        items={introduced} color="text-red-400" />
                    <FindingList title="Resolved security findings"
                        items={resolved} color="text-emerald-400" />
                </div>
                <div className="rounded-lg border border-slate-800 p-4 text-sm space-y-2">
                    <p>Syntax validation: {
                        result.modified?.syntax?.valid === true ? "PASS" :
                        result.modified?.syntax?.valid === false ? "FAIL" : "UNVERIFIED"
                    }</p>
                    <p>Functional policy validation: {
                        result.modified?.functional_policy?.valid === true ? "PASS" :
                        result.modified?.functional_policy?.valid === false ? "FAIL" : "UNVERIFIED"
                    }</p>
                                    <div className="grid gap-3 xl:grid-cols-2">
                    <FindingList
                        title="Original functional findings"
                        items={result.original?.functional_policy?.issues ?? null}
                        color="text-amber-400"
                    />
                    <FindingList
                        title="Modified functional findings"
                        items={result.modified?.functional_policy?.issues ?? null}
                        color="text-red-400"
                    />
                </div>
<p className="text-amber-400">
                        Runtime verification: UNVERIFIED
                    </p>
                    <p>GitHub files modified: No</p>
                    <p>Comparison report saved: No</p>
                    <p>Verification time: {result.simulation?.durationMs ?? "Unknown"} ms</p>
                </div>
            </>}
            <p className="text-xs text-slate-500">
                Static simulation only. Findings are compared by exact
                normalized content. A higher score does not guarantee
                safe execution or successful deployment.
            </p>
        </section>
    );
}
