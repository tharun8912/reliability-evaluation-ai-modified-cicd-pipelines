import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import YamlEditor from "../components/editor/YamlEditor";
import EvaluationResult from "../components/ui/EvaluationResult";
import { pipelineAPI } from "../services/api";

export default function Security() {
    const [workflow, setWorkflow] = useState("");
    const [result, setResult] = useState(null);
    const [validation, setValidation] = useState(null);
    const [loading, setLoading] = useState(false);

    async function analyze() {
        setLoading(true);
        setResult(null);
        setValidation(null);

        try {
            const [evaluation, lint] = await Promise.all([
                pipelineAPI.evaluate(workflow),
                pipelineAPI.validate(workflow)
            ]);

            setResult(evaluation.data);
            setValidation(lint.data);
            toast.success("Analysis completed");
        } catch {
            toast.error("Security analysis failed");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="space-y-6 p-6">
            <h1 className="text-3xl font-bold">Security Analysis</h1>
            <p className="text-slate-400">
                Inspect workflow security policies and GitHub Actions syntax.
            </p>

            <YamlEditor value={workflow} onChange={setWorkflow} />

            <button
                onClick={analyze}
                disabled={loading || !workflow.trim()}
                className="flex gap-2 rounded-lg bg-blue-600 px-5 py-3 disabled:opacity-50"
            >
                <ShieldCheck size={20} />
                {loading ? "Analyzing..." : "Analyze Security"}
            </button>

            {validation && (
                <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                    <h2 className="mb-4 text-xl font-semibold">
                        Actionlint Validation
                    </h2>

                    <p>Status: {validation.status}</p>

                    <p className="mt-2">
                        Result: {validation.valid === true
                            ? "PASSED"
                            : validation.valid === false
                                ? "FAILED"
                                : "UNAVAILABLE"}
                    </p>

                    <pre className="mt-4 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-4">
                        {JSON.stringify(validation.issues || [], null, 2)}
                    </pre>
                </section>
            )}

            <EvaluationResult result={result} />
        </div>
    );
}
