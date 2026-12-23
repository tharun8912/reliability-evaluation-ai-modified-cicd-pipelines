import WhatIfSimulation from "../components/dashboard/WhatIfSimulation.jsx";
import { useState } from "react";
import { GitCompare, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from "recharts";
import YamlEditor from "../components/editor/YamlEditor";
import EvaluationResult from "../components/ui/EvaluationResult";
import { pipelineAPI } from "../services/api";

export default function Compare() {
    const [original, setOriginal] = useState("");
    const [modified, setModified] = useState("");
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    async function comparePipelines() {
        if (!original.trim() || !modified.trim()) {
            toast.error("Both workflows are required");
            return;
        }

        setLoading(true);
        setResult(null);

        try {
            const response = await pipelineAPI.compare(
                original,
                modified
            );

            setResult(response.data);

            if (response.data.persisted) {
                toast.success("Comparison completed and saved");
            } else {
                toast.warning("Comparison completed but not saved");
            }
        } catch (error) {
            toast.error(
                error.response?.data?.error ||
                "Comparison failed"
            );
        } finally {
            setLoading(false);
        }
    }

    const chartData = result ? [
        {
            name: "Original",
            score: result.original.combined_score
        },
        {
            name: "Modified",
            score: result.modified.combined_score
        }
    ] : [];

    return (
        <div className="space-y-6 p-6">
            <div>
                <h1 className="text-3xl font-bold">
                    Compare Pipelines
                </h1>

                <p className="mt-2 text-slate-400">
                    Compare original and modified CI/CD workflows
                    to identify policy regressions and improvements.
                </p>
            </div>

                        <button
                type="button"
                disabled={loading}
                onClick={() => {
                    const baseline = [
                        "name: Baseline CI",
                        "on: push",
                        "permissions:",
                        "  contents: read",
                        "jobs:",
                        "  test:",
                        "    runs-on: ubuntu-latest",
                        "    timeout-minutes: 10",
                        "    steps:",
                        "      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262",
                        "      - run: python -m pytest"
                    ].join("\n");
                    setOriginal(baseline);
                    setModified(baseline.replace(
                        "python -m pytest",
                        "echo Build complete"
                    ));
                    setResult(null);
                }}
                className="rounded-lg border border-blue-500 px-4 py-2 text-blue-400"
            >
                Load Regression Demo
            </button>
<div className="grid gap-5 xl:grid-cols-2">
                <YamlEditor
                    title="Original Workflow"
                    value={original}
                    onChange={setOriginal}
                />

                <YamlEditor
                    title="Modified Workflow"
                    value={modified}
                    onChange={setModified}
                />
            </div>

            <button
                onClick={comparePipelines}
                disabled={
                    loading ||
                    !original.trim() ||
                    !modified.trim()
                }
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-medium hover:bg-blue-500 disabled:opacity-50"
            >
                {loading
                    ? <LoaderCircle size={18} className="animate-spin" />
                    : <GitCompare size={18} />}

                {loading ? "Comparing..." : "Compare Pipelines"}
            </button>

            <WhatIfSimulation original={original} modified={modified} />

            {result && (
                <>
                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                            <p className="text-slate-400">
                                Original Score
                            </p>
                            <p className="mt-3 text-4xl font-bold text-emerald-400">
                                {result.original.combined_score}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                            <p className="text-slate-400">
                                Modified Score
                            </p>
                            <p className="mt-3 text-4xl font-bold text-amber-400">
                                {result.modified.combined_score}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                            <p className="text-slate-400">
                                Score Difference
                            </p>

                            <p className={`mt-3 text-4xl font-bold ${
                                result.score_difference < 0
                                    ? "text-red-400"
                                    : result.score_difference > 0
                                        ? "text-emerald-400"
                                        : "text-slate-300"
                            }`}>
                                {result.score_difference > 0 ? "+" : ""}
                                {result.score_difference}
                            </p>

                            <p className="mt-2 text-sm">
                                {result.original?.syntax?.valid !== true || result.modified?.syntax?.valid !== true || result.original?.workflow?.valid !== true || result.modified?.workflow?.valid !== true ? "INVALID INPUT" : result.comparison_status}
                            </p>
                        </div>
                    </div>

                    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <h2 className="mb-5 text-xl font-semibold">
                            Pipeline Score Comparison
                        </h2>

                        <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={chartData}>
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="#334155"
                                />
                                <XAxis
                                    dataKey="name"
                                    stroke="#94a3b8"
                                />
                                <YAxis
                                    domain={[0, 100]}
                                    stroke="#94a3b8"
                                />
                                <Tooltip
                                    contentStyle={{
                                        backgroundColor: "#0f172a",
                                        borderColor: "#334155",
                                        color: "#e2e8f0"
                                    }}
                                />
                                <Bar
                                    dataKey="score"
                                    fill="#3b82f6"
                                    radius={[6, 6, 0, 0]}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </section>

                                
<div className="grid gap-5 xl:grid-cols-2">
                        <div>
                            <h2 className="mb-4 text-xl font-semibold">
                                Original Evaluation
                            </h2>
                            <EvaluationResult result={result.original} />
                        </div>

                        <div>
                            <h2 className="mb-4 text-xl font-semibold">
                                Modified Evaluation
                            </h2>
                            <EvaluationResult result={result.modified} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
