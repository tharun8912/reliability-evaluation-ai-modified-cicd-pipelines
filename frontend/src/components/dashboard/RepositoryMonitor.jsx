import { useEffect, useState } from "react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    Legend
} from "recharts";

const API = (
    import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api"
).replace(/\/$/, "");

function Status({ value }) {
    const colors = {
        PASS: "bg-green-500/10 text-green-400",
        FAIL: "bg-red-500/10 text-red-400",
        COMPLETED: "bg-green-500/10 text-green-400",
        FAILED: "bg-red-500/10 text-red-400",
        PROCESSING: "bg-blue-500/10 text-blue-400",
        PENDING: "bg-yellow-500/10 text-yellow-400",
        INCONCLUSIVE: "bg-yellow-500/10 text-yellow-400"
    };

    return (
        <span className={`rounded-lg px-3 py-1 text-xs font-semibold ${
            colors[value] || "bg-slate-700 text-slate-300"
        }`}>
            {value || "N/A"}
        </span>
    );
}

export default function RepositoryMonitor() {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState("all");
    const [selected, setSelected] = useState(null);
    const [updated, setUpdated] = useState(null);
    const [refresh, setRefresh] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        let busy = false;

        async function load() {
            if (busy) return;
            busy = true;

            try {
                const response = await fetch(`${API}/repositories`, {
                    signal: controller.signal
                });

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }

                const result = await response.json();

                if (!controller.signal.aborted) {
                    setData(result);
                    setError("");
                    setUpdated(new Date());
                }
            } catch (err) {
                if (!controller.signal.aborted) {
                    setData(null);
                    setSelected(null);
                    setError(err.message);
                }
            } finally {
                busy = false;
            }
        }

        load();
        const timer = setInterval(load, 15000);

        return () => {
            clearInterval(timer);
            controller.abort();
        };
    }, [refresh]);

    const deliveries = data?.deliveries || [];
    const summary = data?.summary || {};

    const prs = deliveries.filter(
        item => item.event === "pull_request"
    );

    const passed = prs.filter(
        item => item.result?.decision === "PASS"
    ).length;

    const rejected = prs.filter(
        item => item.result?.decision === "FAIL"
    ).length;

    const regressions = prs.filter(
        item => item.result?.results?.some(
            result => result.regression === true
        )
    ).length;

    const chartData = [...prs].reverse().flatMap(
        item => (item.result?.results || [])
            .filter(result =>
                Number.isFinite(result.originalScore) &&
                Number.isFinite(result.modifiedScore)
            )
            .map(result => ({
                commit: item.commit.slice(0, 7),
                original: result.originalScore,
                modified: result.modifiedScore
            }))
    );

    const visible = deliveries.filter(
        item => filter === "all" || item.event === filter
    );

    const metrics = [
        ["Total deliveries", summary.total, "text-white"],
        ["Completed", summary.completed, "text-green-400"],
        ["Pending", summary.pending, "text-yellow-400"],
        ["Processing", summary.processing, "text-blue-400"],
        ["Processing failures", summary.failed, "text-red-400"],
        ["PR gates passed", passed, "text-green-400"],
        ["PR gates failed", rejected, "text-red-400"],
        ["PR regression events", regressions, "text-orange-400"]
    ];

    const selectedDelivery = deliveries.find(
        item => item._id === selected
    );

    return (
        <section className="space-y-6 p-4 text-slate-100">

            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold">
                        Repository Monitoring
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                        GitHub initial scans, push and pull request evaluations
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                        {updated
                            ? `Last updated: ${updated.toLocaleTimeString()}`
                            : "Waiting for monitoring data"}
                    </p>
                </div>

                <button
                    onClick={() => setRefresh(value => value + 1)}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm hover:bg-blue-500"
                >
                    Refresh
                </button>
            </div>

            {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-400">
                    Monitoring API unavailable: {error}

                </div>
            )}

            {!data && !error && (
                <p className="text-slate-400">Loading repository data...</p>
            )}

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {metrics.map(([label, value, color]) => (
                    <div
                        key={label}
                        className="rounded-xl border border-slate-800 bg-slate-900 p-5"
                    >
                        <p className="text-sm text-slate-400">{label}</p>
                        <p className={`mt-2 text-3xl font-bold ${color}`}>
                            {data ? (value ?? 0) : "--"}
                        </p>
                    </div>
                ))}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="mb-4 text-lg font-semibold">
                    Pipeline Score Comparison
                </h3>

                {chartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={320}>
                        <BarChart data={chartData}>
                            <CartesianGrid
                                stroke="#334155"
                                strokeDasharray="3 3"
                            />
                            <XAxis dataKey="commit" stroke="#94a3b8" />
                            <YAxis domain={[0, 100]} stroke="#94a3b8" />
                            <Tooltip
                                contentStyle={{
                                    background: "#0f172a",
                                    border: "1px solid #334155",
                                    color: "#ffffff"
                                }}
                            />
                            <Legend />
                            <Bar
                                dataKey="original"
                                name="Original score"
                                fill="#64748b"
                                radius={[5, 5, 0, 0]}
                            />
                            <Bar
                                dataKey="modified"
                                name="Modified score"
                                fill="#3b82f6"
                                radius={[5, 5, 0, 0]}
                            />
                        </BarChart>
                    </ResponsiveContainer>
                ) : (
                    <p className="text-slate-400">
                        No completed score comparisons available.
                    </p>
                )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-semibold">
                        Webhook Evaluation History
                    </h3>

                    <select
                        value={filter}
                        onChange={event => setFilter(event.target.value)}
                        className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-sm"
                    >
                        <option value="all">All events</option>
                        <option value="initial_scan">Initial scans</option>
                            <option value="push">Push events</option>
                        <option value="pull_request">Pull requests</option>
                    </select>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-700 text-slate-400">
                            <tr>
                                {[
                                    "Event",
                                    "Commit",
                                    "Queue",
                                    "Gate",
                                    "Attempts",
                                    "Date",
                                    "Details"
                                ].map(label => (
                                    <th key={label} className="p-3">
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        <tbody>
                            {visible.map(item => (
                                <tr
                                    key={item._id}
                                    className="border-b border-slate-800 hover:bg-slate-800/50"
                                >
                                    <td className="p-3">
                                        {item.event}
                                        {item.result?.pullRequest
                                            ? ` #${item.result.pullRequest}`
                                            : ""}
                                    </td>

                                    <td className="p-3 font-mono text-blue-400">
                                        {item.commit?.slice(0, 7)}
                                    </td>

                                    <td className="p-3">
                                        <Status value={item.status} />
                                    </td>

                                    <td className="p-3">
                                        <Status value={item.result?.decision} />
                                    </td>

                                    <td className="p-3">
                                        {item.attempts}
                                    </td>

                                    <td className="p-3 text-slate-400">
                                        {new Date(item.createdAt).toLocaleString()}
                                    </td>

                                    <td className="p-3">
                                        <button
                                            onClick={() =>
                                                setSelected(
                                                    selected === item._id
                                                        ? null
                                                        : item._id
                                                )
                                            }
                                            className="text-blue-400 hover:underline"
                                        >
                                            View
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {visible.length === 0 && (
                        <p className="p-5 text-slate-400">
                            No matching deliveries.
                        </p>
                    )}
                </div>
            </div>

            {selectedDelivery && (
                <div className="rounded-xl border border-slate-700 bg-slate-900 p-5">
                    <div className="mb-4 flex justify-between">
                        <h3 className="font-semibold">
                            Evaluation Details
                        </h3>
                        <button
                            onClick={() => setSelected(null)}
                            className="text-slate-400"
                        >
                            Close
                        </button>
                    </div>

                    <p className="break-all text-sm text-slate-400">
                        {selectedDelivery.repository}
                    </p>

                    {(selectedDelivery.result?.results || []).map(result => (
                        <div
                            key={result.path}
                            className="mt-4 rounded-lg border border-slate-800 p-4"
                        >
                            <p className="break-all font-mono text-sm">
                                {result.path}
                            </p>

                            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                                <div>
                                    <p className="text-xs text-slate-400">Original</p>
                                    <p className="text-xl">{result.originalScore ?? "N/A"}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400">Modified</p>
                                    <p className="text-xl">{result.modifiedScore ?? "N/A"}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400">Difference</p>
                                    <p className={`text-xl ${
                                        result.scoreDifference < 0
                                            ? "text-red-400"
                                            : "text-green-400"
                                    }`}>
                                        {result.scoreDifference > 0 ? "+" : ""}
                                        {result.scoreDifference ?? "N/A"}
                                    </p>
                                </div>
                                <div>
                                    <p className="mb-2 text-xs text-slate-400">Decision</p>
                                    <Status value={result.decision} />
                                </div>
                            </div>

                            <p className="mt-4 text-sm">
                                Change: {result.change} |
                                Regression: {result.regression === true
                                    ? " Yes"
                                    : result.regression === false
                                        ? " No"
                                        : " N/A"}
                            </p>

                            {(result.failures || []).map(failure => (
                                <p key={failure} className="mt-2 text-sm text-red-400">
                                    {failure}
                                </p>
                            ))}
                        </div>
                    ))}

                    {!selectedDelivery.result?.results?.length && (
                        <pre className="mt-4 overflow-auto rounded-lg bg-slate-950 p-4 text-xs">
                            {JSON.stringify(selectedDelivery.result, null, 2)}
                        </pre>
                    )}
                </div>
            )}

            <p className="text-xs text-slate-500">
                Auto-refresh: 15 seconds. PR metrics use the latest 100
                deliveries. Policy scores do not represent verified runtime
                reliability. Queue completion does not imply a passing gate.
            </p>
        </section>
    );
}
