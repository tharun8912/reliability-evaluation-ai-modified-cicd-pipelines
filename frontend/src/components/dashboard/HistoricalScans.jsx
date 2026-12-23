import { useState, useEffect, useCallback } from "react";
import { History } from "lucide-react";
import {
    ResponsiveContainer, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip
} from "recharts";
export default function HistoricalScans({ repository }) {
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const query = new URLSearchParams({
        installationId: repository.installationId,
        repositoryId: repository.id
    }).toString();
    const load = useCallback(async (signal) => {
        try {
            const response = await fetch(
                "/api/historical-scans?" + query,
                { signal, credentials: "same-origin" }
            );
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "History unavailable.");
            }
            if (!signal?.aborted) setRows(data.history || []);
        } catch (err) {
            if (!signal?.aborted) setError(err.message);
        }
    }, [query]);
    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);
        return () => controller.abort();
    }, [load]);
    const pending = rows.some(row =>
        ["PENDING", "PROCESSING"].includes(row.status)
    );
    useEffect(() => {
        if (!pending) return;
        const controller = new AbortController();
        const timer = setInterval(
            () => load(controller.signal), 15000
        );
        return () => {
            controller.abort();
            clearInterval(timer);
        };
    }, [load, pending]);
    async function scan() {
        setBusy(true);
        setError("");
        try {
            const response = await fetch("/api/historical-scans", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    installationId: repository.installationId,
                    repositoryId: repository.id
                })
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Unable to start scans.");
            }
            setMessage(
                `${data.queued} scans queued. ${data.duplicates} already registered.`
            );
            await load();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }
    const graph = rows
        .filter(row => row.status === "COMPLETED" &&
            Number.isFinite(row.score))
        .map(row => ({
            name: row.commit.slice(0, 7),
            score: row.score
        }));
    return (
        <section className="space-y-5 rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-xl font-semibold">
                    <History className="text-blue-400"/>
                    Historical Pipeline Analysis
                </h3>
                <button
                    disabled={busy || pending ||
                        !repository.canConnect || !repository.connected}
                    onClick={scan}
                    className="rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium disabled:opacity-50"
                >
                    {busy ? "Queuing scans..." : "Scan Latest 10 Commits"}
                </button>
            </div>
            <p className="text-sm text-slate-400">
                Historical workflow snapshots evaluated using today's policies.
                No GitHub files or checks are modified.
            </p>
            {message && <p className="text-blue-400">{message}</p>}
            {error && <p className="text-red-400">{error}</p>}
            {pending && (
                <p className="text-amber-400">
                    Historical scans are processing. Results refresh automatically.
                </p>
            )}
            {graph.length > 0 && (
                <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={graph}>
                            <CartesianGrid stroke="#334155" strokeDasharray="3 3"/>
                            <XAxis dataKey="name" tick={{fill: "#94a3b8"}}/>
                            <YAxis domain={[0,100]} tick={{fill: "#94a3b8"}}/>
                            <Tooltip contentStyle={{backgroundColor:"#0f172a"}}/>
                            <Line type="monotone" dataKey="score"
                                name="Policy score" stroke="#60a5fa"
                                strokeWidth={3} dot={{r:5}}/>
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="text-slate-400">
                        <tr>
                            {["Commit", "Commit date", "Scan", "Score", "Gate"].map(label =>
                                <th key={label} className="p-3">{label}</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr key={row.commit} className="border-t border-slate-800">
                                <td className="p-3 font-mono">{row.commit.slice(0,7)}</td>
                                <td className="p-3 whitespace-nowrap">
                                    {row.commitDate ? new Date(row.commitDate).toLocaleString() : "—"}
                                </td>
                                <td className="p-3">{row.status}</td>
                                <td className="p-3">
                                    {Number.isFinite(row.score) ? row.score + "/100" : "—"}
                                </td>
                                <td className={`p-3 font-semibold ${
                                    row.decision === "PASS" ? "text-green-400" :
                                    row.decision === "FAIL" ? "text-red-400" :
                                    "text-slate-400"
                                }`}>
                                    {row.resultStatus === "NO_WORKFLOWS"
                                        ? "No workflows"
                                        : row.decision || "—"}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!rows.length && (
                <p className="text-sm text-slate-400">
                    No historical scans yet.
                </p>
            )}
        </section>
    );
}
