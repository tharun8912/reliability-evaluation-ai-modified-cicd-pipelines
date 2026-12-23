import WhatIfSimulation from "./WhatIfSimulation.jsx";
import CreateCorrectionPR from "./CreateCorrectionPR.jsx";
import CorrectionReview from "./CorrectionReview";
import { useEffect, useRef, useState } from "react";
import { Sparkles, LoaderCircle, Download, GitCompare } from "lucide-react";

const panel = "min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5";
const field = "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm";
const displayScore = value => Number.isFinite(value) ? value + "/100" : "—";
const deltaLabel = value => Number.isFinite(value) ? (value > 0 ? "+" : "") + value : "—";

async function requestCorrection(query, options) {
    const response = await fetch("/api/repository-corrections" + query, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Repository correction request failed.");
    return result;
}

function Score({ label, score, color, detail }) {
    return <div className="rounded-lg border border-slate-800 bg-slate-950 p-4">
        <p className="text-sm text-slate-400">{label}</p>
        <p className={`mt-2 text-2xl font-bold ${color}`}>{score}</p>
        {detail && <p className="mt-1 text-xs text-slate-400">{detail}</p>}
    </div>;
}

function WorkflowCorrection({ identity, baseline, onProposalChange }) {
    const [report, setReport] = useState(null);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const active = useRef(null);
    const query = "?" + new URLSearchParams(identity).toString();
    useEffect(() => {
        onProposalChange?.({
            identity, report, loading, busy, error
        });
    }, [query, report, loading, busy, error, onProposalChange]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        requestCorrection(query, { signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setReport(data.report); })
            .catch(err => { if (!controller.signal.aborted) setError(err.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => { controller.abort(); active.current?.abort(); };
    }, [query]);

    async function generate() {
        if (busy || loading) return;
        const controller = new AbortController();
        active.current = controller;
        setBusy(true);
        setError("");
        setPreview(null);
        try {
            const data = await requestCorrection("", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(identity), signal: controller.signal
            });
            if (!controller.signal.aborted) {
                setReport(data.report);
                setPreview(data);
            }
        } catch (err) {
            if (!controller.signal.aborted) setError(err.message);
        } finally {
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    function download() {
        if (!preview?.proposedWorkflow) return;
        const url = URL.createObjectURL(new Blob([preview.proposedWorkflow], { type: "text/yaml;charset=utf-8" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "proposed-" + identity.path.split("/").pop();
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    const originalScore = report?.originalScore ?? baseline.modifiedScore;
    const decision = report?.modifiedGate;
    const safeLabel = report ? (!report.changed ? "No YAML change generated" :
        decision !== "PASS" ? "Proposal did not pass validation" :
        report.outcome === "REGRESSION" ? "Score regressed — review required" :
        "Static policy gate passed — review required") : null;

    return <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
            <Score label="Original score" score={displayScore(originalScore)} color="text-emerald-400" detail={report ? report.originalGate : "Scanned workflow"}/>
            <Score label="Modified score" score={displayScore(report?.modifiedScore)} color="text-amber-400" detail={report ? decision : "Not generated yet"}/>
            <Score label="Score difference" score={deltaLabel(report?.scoreDifference)} color={report?.scoreDifference > 0 ? "text-emerald-400" : report?.scoreDifference < 0 ? "text-red-400" : "text-slate-300"} detail={report?.outcome}/>
        </div>
        {Number.isFinite(originalScore) && <div className="space-y-3 rounded-lg border border-slate-800 p-4">
            {[["Original", originalScore, "bg-emerald-500"], ["Proposed", report?.modifiedScore, "bg-amber-500"]].map(([name,score,color]) =>
                <div key={name} className="flex items-center gap-3">
                    <span className="w-20 text-sm text-slate-400">{name}</span>
                    <div className="h-3 flex-1 rounded bg-slate-800">
                        {Number.isFinite(score) && <div className={`h-3 rounded ${color}`} style={{width: Math.max(0,Math.min(100,score)) + "%"}}/>}
                    </div>
                    <span className="w-12 text-right text-sm">{Number.isFinite(score) ? score : "—"}</span>
                </div>
            )}
        </div>}
        <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || loading} onClick={generate}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium hover:bg-blue-500 disabled:opacity-50">
                {busy ? <LoaderCircle size={17} className="animate-spin"/> : <Sparkles size={17}/>}
                {busy ? "Generating and validating..." : report ? "Generate another AI correction" : "Generate & validate AI correction"}
            </button>
            {loading && <span className="text-sm text-slate-400">Loading saved comparison…</span>}
            {preview && <button type="button" onClick={download} className={field + " flex items-center gap-2"}><Download size={16}/> Download proposed YAML</button>}
            {report?.model && <span className="text-xs text-slate-400">Correction method: {report.model}</span>}
        </div>
        {busy && <p role="status" className="text-sm text-slate-400">Ollama may take a few minutes. Keep this workflow open. No changes will be committed.</p>}
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {safeLabel && <p className={`text-sm font-medium ${report.modifiedGate === "PASS" && report.changed && report.outcome !== "REGRESSION" ? "text-emerald-400" : "text-amber-400"}`}>{safeLabel}</p>}
        {report && !preview && !busy && <p className="text-xs text-slate-400">Saved scores for this exact commit. Generate a new proposal to view its YAML; source text is not stored.</p>}
        {preview && <>
            <CorrectionReview preview={preview} />
<WhatIfSimulation original={preview.originalWorkflow} modified={preview.proposedWorkflow} />
            {preview.modifiedFailures?.length > 0 && <div className="rounded-lg border border-amber-900 bg-amber-950/30 p-3 text-sm text-amber-300">
                <p className="font-semibold">Remaining validation failures</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">{preview.modifiedFailures.map((failure,i) => <li key={i}>{failure}</li>)}</ul>
            </div>}
            <div className="grid gap-3 xl:grid-cols-2">
                {[["Original YAML",preview.originalWorkflow],["Proposed YAML — review before use",preview.proposedWorkflow]].map(([label,code]) =>
                    <div className="min-w-0" key={label}>
                        <h4 className="mb-2 text-sm font-medium">{label}</h4>
                        <pre className="max-h-96 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs leading-5">{code}</pre>
                    </div>
                )}
            </div>
        </>}
        {preview && <CreateCorrectionPR key={preview.report.updatedAt} identity={identity} preview={preview} />}
        <p className="text-xs text-slate-500">Advisory only. Static validation does not prove test behavior, action SHA existence, or successful deployment. Repository files and GitHub checks are unchanged.</p>
    </div>;
}

function SnapshotCorrection({ selectedRepository, snapshot, onProposalChange }) {
    const workflows = snapshot.result.results.filter(w => w.change === "SNAPSHOT" && typeof w.path === "string");
    const [selectedPath,setSelectedPath] = useState(workflows[0]?.path || "");
    const workflow = workflows.find(w => w.path === selectedPath) || workflows[0];
    if (!workflow) return <p className="text-sm text-slate-400">No workflow is available in this scan.</p>;
    const identity = {
        installationId: selectedRepository.installationId,
        repositoryId: selectedRepository.id,
        commit: snapshot.commit,
        path: workflow.path
    };
    return <>
        <label className="block text-sm text-slate-400">Workflow from completed default-branch scan
            <select value={workflow.path} className={field + " mt-2 block w-full text-slate-100"} onChange={e => setSelectedPath(e.target.value)}>
                {workflows.map(w => <option key={w.path} value={w.path}>{w.path}</option>)}
            </select>
        </label>
        <p className="text-xs text-slate-400">Source commit: <span className="font-mono">{snapshot.commit?.slice(0,7)}</span></p>
        <WorkflowCorrection key={JSON.stringify(identity)} identity={identity} baseline={workflow} onProposalChange={onProposalChange}/>
    </>;
}
export default function RepositoryCorrection({ repository, deliveries, onProposalChange }) {
    const snapshot = deliveries.find(r => r.status === "COMPLETED" &&
        ["initial_scan","push"].includes(r.event) &&
        Array.isArray(r.result?.results));
    return <section className={panel + " space-y-4"}>
        <div className="flex items-center gap-2">
            <GitCompare className="text-blue-400" size={22}/>
            <h3 className="text-lg font-semibold">Original vs modified pipeline</h3>
        </div>
        <p className="text-sm text-slate-400">Generate a proposed correction directly from the scanned repository, then compare both independently validated policy scores.</p>
        {snapshot && repository ?
            <SnapshotCorrection key={`${repository.installationId}:${repository.id}:${snapshot.commit}`} selectedRepository={repository} snapshot={snapshot} onProposalChange={onProposalChange}/> :
            <p className="text-sm text-slate-400">Complete a default-branch scan first to enable repository-based correction.</p>}
    </section>;
}
