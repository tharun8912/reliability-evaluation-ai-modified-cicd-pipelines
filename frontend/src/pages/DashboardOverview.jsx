import { useEffect, useState } from "react";
import {
    ShieldCheck,
    GitBranch,
    Database,
    Activity,
    RefreshCw
} from "lucide-react";
import { pipelineAPI } from "../services/api";
import DashboardCharts from "../components/dashboard/DashboardCharts";

export default function App() {
    const [health, setHealth] = useState("Checking");
    const [reports, setReports] = useState([]);
    const [total, setTotal] = useState(null);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    async function loadDashboard() {
        setLoading(true);
        setError("");

        const [healthResult, historyResult] =
            await Promise.allSettled([
                pipelineAPI.health(),
                pipelineAPI.history({ limit: 100 })
            ]);

        setHealth(
            healthResult.status === "fulfilled" &&
            healthResult.value.data.status === "healthy"
                ? "Online"
                : "Offline"
        );

        if (historyResult.status === "fulfilled") {
            setReports(historyResult.value.data.reports || []);
            setTotal(historyResult.value.data.total);
        } else {
            setReports([]);
            setTotal(null);
            setError("Unable to retrieve evaluation history.");
        }

        setLoading(false);
    }

    useEffect(() => {
        loadDashboard();

        const interval = setInterval(loadDashboard, 30000);

        return () => clearInterval(interval);
    }, []);

    const latest = reports.find(report =>
        Number.isFinite(report.originalScore) &&
        Number.isFinite(report.modifiedScore)
    );

    const cards = [
        {
            label: "Latest Comparison - Original",
            value: latest?.originalScore ?? "--",
            icon: GitBranch,
            color: "text-emerald-400"
        },
        {
            label: "Latest Comparison - Modified",
            value: latest?.modifiedScore ?? "--",
            icon: Activity,
            color: "text-amber-400"
        },
        {
            label: "Security Findings",
            value: latest?.securityIssueCount ?? "--",
            icon: ShieldCheck,
            color: "text-blue-400"
        },
        {
            label: "Stored Reports",
            value: total ?? "--",
            icon: Database,
            color: "text-violet-400"
        }
    ];

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100">
            <header className="border-b border-slate-800 px-6 py-5">
                <div className="mx-auto flex max-w-7xl items-center justify-between">
                    <div className="flex items-center gap-3">
                        <ShieldCheck
                            size={34}
                            className="text-blue-400"
                        />
                        <div>
                            <h1 className="text-xl font-bold">
                                PipeTrust AI
                            </h1>
                            <p className="text-xs text-slate-400">
                                CI/CD Reliability Evaluation
                            </p>
                        </div>
                    </div>

                    <span className={
                        health === "Online"
                            ? "text-emerald-400"
                            : "text-amber-400"
                    }>
                        Engine: {health}
                    </span>
                </div>
            </header>

            <main className="mx-auto max-w-7xl p-6">
                <div className="mb-8 flex items-center justify-between">
                    <div>
                        <h2 className="text-3xl font-bold">
                            Reliability Overview
                        </h2>
                        <p className="mt-2 text-slate-400">
                            Monitor pipeline evaluations and security findings.
                        </p>
                    </div>

                    <button
                        onClick={loadDashboard}
                        disabled={loading}
                        className="flex items-center gap-2 rounded-lg
                                   bg-blue-600 px-4 py-2
                                   disabled:opacity-50"
                    >
                        <RefreshCw size={16} />
                        Refresh
                    </button>
                </div>

                {error && (
                    <p className="mb-5 rounded-lg border border-red-800
                                  bg-red-950 p-4 text-red-300">
                        {error}
                    </p>
                )}

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {cards.map(({ label, value, icon: Icon, color }) => (
                        <div
                            key={label}
                            className="rounded-xl border border-slate-800
                                       bg-slate-900 p-5"
                        >
                            <Icon className={color} size={24} />
                            <p className="mt-4 text-sm text-slate-400">
                                {label}
                            </p>
                            <p className={`mt-2 text-4xl font-bold ${color}`}>
                                {value}
                            </p>
                        </div>
                    ))}
                </div>

                <DashboardCharts reports={reports} />

                <section className="mt-8 rounded-xl border
                                    border-slate-800 bg-slate-900 p-6">
                    <h3 className="mb-5 text-xl font-semibold">
                        Recent Evaluation History
                    </h3>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="text-slate-400">
                                <tr>
                                    {["Type", "Original", "Modified",
                                      "Difference", "Status"].map(title => (
                                        <th key={title} className="p-3">
                                            {title}
                                        </th>
                                    ))}
                                </tr>
                            </thead>

                            <tbody>
                                {reports.slice(0, 10).map(report => (
                                    <tr
                                        key={report._id}
                                        className="border-t border-slate-800"
                                    >
                                        <td className="p-3 capitalize">
                                            {report.type}
                                        </td>
                                        <td className="p-3">
                                            {report.originalScore ?? "--"}
                                        </td>
                                        <td className="p-3">
                                            {report.modifiedScore ?? "--"}
                                        </td>
                                        <td className="p-3">
                                            {report.scoreDifference ?? "--"}
                                        </td>
                                        <td className={
                                            report.status === "REGRESSION"
                                                ? "p-3 text-red-400"
                                                : "p-3 text-slate-300"
                                        }>
                                            {report.status}
                                        </td>
                                    </tr>
                                ))}

                                {!reports.length && (
                                    <tr>
                                        <td colSpan={5}
                                            className="p-8 text-center text-slate-500">
                                            {loading
                                                ? "Loading reports..."
                                                : "No reports available"}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                <p className="mt-6 text-xs text-slate-500">
                    Scores represent policy-based evaluation.
                    Actual workflow execution is not verified.
                </p>
            </main>
        </div>
    );
}


