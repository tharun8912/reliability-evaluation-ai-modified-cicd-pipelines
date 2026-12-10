import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { pipelineAPI } from "../services/api";

export default function Settings() {
    const [health, setHealth] = useState(null);
    const [ai, setAI] = useState(null);
    const [database, setDatabase] = useState(null);
    const [loading, setLoading] = useState(false);

    async function refresh() {
        setLoading(true);

        const gateway = (
            import.meta.env.VITE_API_URL ||
            "http://127.0.0.1:5000/api"
        ).replace(/\/api\/?$/, "");

        const results = await Promise.allSettled([
            pipelineAPI.health(),
            pipelineAPI.aiStatus(),
            fetch(gateway + "/health/database").then(r => {
                if (!r.ok) throw new Error("Database unavailable");
                return r.json();
            })
        ]);

        setHealth(results[0].status === "fulfilled"
            ? results[0].value.data : null);

        setAI(results[1].status === "fulfilled"
            ? results[1].value.data : null);

        setDatabase(results[2].status === "fulfilled"
            ? results[2].value : null);

        setLoading(false);
    }

    useEffect(() => {
        refresh();
    }, []);

    return (
        <div className="space-y-6 p-6">
            <h1 className="text-3xl font-bold">Settings</h1>
            <p className="text-slate-400">
                System information and service connectivity.
            </p>

            <button
                onClick={refresh}
                disabled={loading}
                className="flex gap-2 rounded-lg bg-blue-600 px-4 py-3"
            >
                <RefreshCw size={18} />
                {loading ? "Checking..." : "Refresh System Status"}
            </button>

            <div className="grid gap-4 md:grid-cols-2">
                {[
                    ["Application", "PipeTrust AI v1.0.0"],
                    ["Evaluation Engine", health ? "Online" : "Unavailable"],
                    ["AI API", ai ? "Online" : "Unavailable"],
                    ["AI Provider", ai?.provider || "Unknown"],
                    ["AI Model", ai?.model || "Unknown"],
                    ["Database", database?.connected === true
                        ? "Connected"
                        : "Check database details"],
                    ["Arbitrary Workflow Execution",
                        ai?.execution_enabled === false
                            ? "Disabled"
                            : "Unknown"],
                    ["Deployment", "Local Development"]
                ].map(([name, value]) => (
                    <div key={name} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <p className="text-slate-400">{name}</p>
                        <p className="mt-3 text-xl font-semibold">{value}</p>
                    </div>
                ))}
            </div>

            <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                <h2 className="mb-4 text-xl font-semibold">Service Details</h2>
                <pre className="overflow-auto whitespace-pre-wrap rounded bg-slate-950 p-4">
                    {JSON.stringify({ health, ai, database }, null, 2)}
                </pre>
            </section>
        </div>
    );
}
