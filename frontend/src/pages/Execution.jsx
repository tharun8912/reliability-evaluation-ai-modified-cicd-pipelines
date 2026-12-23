import { useState } from "react";
import { Terminal, Play } from "lucide-react";
import { toast } from "sonner";
import { pipelineAPI } from "../services/api";

export default function Execution() {
    const composeMode = false;
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    async function execute() {
        setLoading(true);
        setResult(null);

        try {
            const response = await pipelineAPI.execute();
            setResult(response.data);
            toast.success("Execution request completed");
        } catch (error) {
            toast.error(error.response?.data?.error || "Execution failed. Check the execution service.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="space-y-6 p-6">
            <h1 className="text-3xl font-bold">Execution Tests</h1>

            <p className="text-slate-400">
                Execute trusted benchmark tests in an isolated Docker environment.
            </p>

            <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <h2 className="mb-4 text-xl font-semibold">
                    Execution Environment
                </h2>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[
                        ["Container", "pipetrust-runner:1.0"],
                        ["Memory Limit", "512 MB"],
                        ["CPU Limit", "1 CPU"],
                        ["Network", "Internal only"],
                        ["Filesystem", "Read-only"],
                        ["Timeout", "60 seconds"]
                    ].map(([name, value]) => (
                        <div key={name} className="rounded-lg bg-slate-950 p-4">
                            <p className="text-slate-400">{name}</p>
                            <p className="mt-2 font-semibold">{value}</p>
                        </div>
                    ))}
                </div>
            </section>

            {composeMode && <p className="rounded-lg border border-amber-700 p-3 text-amber-300">
                Controlled runtime execution is intentionally unavailable in Docker Compose mode.
                Static pipeline evaluation remains available.
            </p>}
            <button
                onClick={execute}
                disabled={loading || composeMode}
                className="flex gap-2 rounded-lg bg-blue-600 px-5 py-3 disabled:opacity-50"
            >
                <Play size={20} />
                {loading ? "Executing..." : "Run Controlled Tests"}
            </button>

            {result && (
                <>
                    <div className="grid gap-4 sm:grid-cols-3">
                        {[
                            ["Status", result.status],
                            ["Duration", result.duration_seconds == null
                                ? "N/A"
                                : result.duration_seconds + " seconds"],
                            ["Exit Code", result.exit_code ?? "N/A"]
                        ].map(([name, value]) => (
                            <div key={name} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                                <p className="text-slate-400">{name}</p>
                                <p className="mt-3 text-2xl font-bold">{value}</p>
                            </div>
                        ))}
                    </div>

                    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <h2 className="mb-4 flex gap-2 text-xl font-semibold">
                            <Terminal /> Execution Logs
                        </h2>

                        <pre className="overflow-auto whitespace-pre-wrap rounded-lg bg-black p-5 text-sm text-emerald-400">
                            {result.stdout || result.error || "No output"}
                        </pre>

                        {result.stderr && (
                            <pre className="mt-4 whitespace-pre-wrap text-red-400">
                                {result.stderr}
                            </pre>
                        )}
                    </section>

                    <p className="text-sm text-amber-400">
                        Controlled sample tests only. Actual uploaded workflow
                        execution is not verified.
                    </p>
                </>
            )}
        </div>
    );
}
