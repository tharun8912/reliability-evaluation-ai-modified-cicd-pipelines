import { useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pipelineAPI } from "../services/api";

export default function History() {
    const [reports, setReports] = useState([]);
    const [type, setType] = useState("");
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(false);

    async function loadReports() {
        setLoading(true);

        try {
            const response = await pipelineAPI.history({
                page,
                limit: 20,
                ...(type ? { type } : {})
            });

            setReports(response.data.reports);
            setTotal(response.data.total);
        } catch {
            toast.error("Unable to load reports");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadReports();
    }, [type, page]);

    async function deleteReport(id) {
        if (!window.confirm("Permanently delete this report?")) return;

        try {
            await pipelineAPI.deleteReport(id);
            toast.success("Report deleted");

            if (reports.length === 1 && page > 1) {
                setPage(page - 1);
            } else {
                loadReports();
            }
        } catch {
            toast.error("Unable to delete report");
        }
    }

    return (
        <div className="space-y-6 p-6">
            <h1 className="text-3xl font-bold">Report History</h1>

            <p className="text-slate-400">
                View and manage stored pipeline evaluation reports.
            </p>

            <div className="flex flex-wrap items-center gap-4">
                <select
                    value={type}
                    onChange={e => {
                        setType(e.target.value);
                        setPage(1);
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 p-3"
                >
                    <option value="">All Reports</option>
                    <option value="evaluation">Evaluation</option>
                    <option value="comparison">Comparison</option>
                    <option value="generation">AI Generation</option>
                    <option value="correction">AI Correction</option>
                </select>

                <button
                    onClick={loadReports}
                    disabled={loading}
                    className="flex gap-2 rounded-lg bg-blue-600 px-4 py-3"
                >
                    <RefreshCw size={18} />
                    Refresh
                </button>

                <span className="text-slate-400">
                    Total Reports: {total}
                </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
                <table className="w-full text-left text-sm">
                    <thead className="bg-slate-800">
                        <tr>
                            {["Type", "Original", "Modified", "Difference",
                              "Status", "Model", "Date", "Action"].map(name => (
                                <th key={name} className="p-4">{name}</th>
                            ))}
                        </tr>
                    </thead>

                    <tbody>
                        {reports.map(report => (
                            <tr key={report._id} className="border-t border-slate-800">
                                <td className="p-4 capitalize">{report.type}</td>
                                <td className="p-4">{report.originalScore ?? "-"}</td>
                                <td className="p-4">{report.modifiedScore ?? "-"}</td>
                                <td className="p-4">{report.scoreDifference ?? "-"}</td>
                                <td className="p-4">{report.status}</td>
                                <td className="p-4">{report.model || "-"}</td>
                                <td className="p-4">
                                    {new Date(report.createdAt).toLocaleString()}
                                </td>
                                <td className="p-4">
                                    <button
                                        onClick={() => deleteReport(report._id)}
                                        aria-label="Delete report"
                                        className="text-red-400 hover:text-red-300"
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {!reports.length && (
                    <p className="p-8 text-center text-slate-400">
                        {loading ? "Loading reports..." : "No reports found"}
                    </p>
                )}
            </div>

            <div className="flex items-center gap-4">
                <button
                    disabled={page <= 1 || loading}
                    onClick={() => setPage(page - 1)}
                    className="rounded bg-slate-800 px-4 py-2 disabled:opacity-50"
                >
                    Previous
                </button>

                <span>Page {page}</span>

                <button
                    disabled={page * 20 >= total || loading}
                    onClick={() => setPage(page + 1)}
                    className="rounded bg-slate-800 px-4 py-2 disabled:opacity-50"
                >
                    Next
                </button>
            </div>
        </div>
    );
}
