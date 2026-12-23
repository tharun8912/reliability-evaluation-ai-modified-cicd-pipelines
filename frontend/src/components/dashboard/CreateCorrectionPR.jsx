import { useState } from "react";
import { GitPullRequest } from "lucide-react";
export default function CreateCorrectionPR({ identity, preview }) {
    const [approved, setApproved] = useState(false);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const report = preview?.report;
    if (!report?.changed ||
        report.modifiedGate !== "PASS" ||
        report.scoreDifference < 0 ||
        report.model !== "Rule-based verified GitHub SHA pinning") {
        return null;
    }
    async function createPR() {
        if (!approved || busy || result) return;
        setBusy(true);
        setError("");
        try {
            const response = await fetch("/api/correction-pull-requests", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...identity,
                    approved: true,
                    proposedWorkflow: preview.proposedWorkflow
                })
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "PR creation failed.");
            }
            setResult(data);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }
    return (
        <section className="space-y-4 rounded-xl border border-emerald-800 bg-slate-950 p-5">
            <h3 className="flex items-center gap-2 text-xl font-semibold">
                <GitPullRequest className="text-emerald-400"/>
                Apply verified correction
            </h3>
            <p className="text-slate-400">
                Create a review branch and GitHub pull request without modifying main.
            </p>
            {!result && <>
                <label className="flex items-center gap-3">
                    <input type="checkbox"
                        checked={approved}
                        disabled={busy}
                        onChange={e => setApproved(e.target.checked)}
                    />
                    I have reviewed and approve the proposed YAML.
                </label>
                <button
                    type="button"
                    disabled={!approved || busy}
                    onClick={createPR}
                    className="rounded-lg bg-emerald-600 px-5 py-3 text-white disabled:opacity-40"
                >
                    {busy ? "Validating and creating PR..." : "Create GitHub Pull Request"}
                </button>
            </>}
            {error && <p className="text-red-400">{error}</p>}
            {result && (
                <div className="space-y-2 text-emerald-400">
                    <p>Pull request #{result.pullRequest} created successfully.</p>
                    <a href={result.url} target="_blank" rel="noreferrer"
                        className="underline">
                        Review pull request on GitHub
                    </a>
                </div>
            )}
            <p className="text-xs text-slate-400">
                Manual merge approval and runtime verification are required.
            </p>
        </section>
    );
}
