import { useState } from "react";
import { Play, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import YamlEditor from "../components/editor/YamlEditor";
import EvaluationResult from "../components/ui/EvaluationResult";
import { pipelineAPI } from "../services/api";

export default function Evaluate() {
    const [workflow, setWorkflow] = useState("");
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    async function evaluatePipeline() {
        if (!workflow.trim()) {
            toast.error("Enter or upload a workflow");
            return;
        }

        setLoading(true);
        setResult(null);

        try {
            const response = await pipelineAPI.evaluate(workflow);
            setResult(response.data);

            if (response.data.persisted === true) {
                toast.success("Evaluation completed and saved");
            } else {
                toast.warning("Evaluation completed but report was not saved");
            }
        } catch (error) {
            toast.error(
                error.response?.data?.error ||
                "Evaluation failed. Check backend services."
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="space-y-6 p-6">
            <div>
                <h1 className="text-3xl font-bold">
                    Evaluate Pipeline
                </h1>

                <p className="mt-2 text-slate-400">
                    Analyze GitHub Actions workflows for syntax,
                    security and functional policy compliance.
                </p>
            </div>

            <YamlEditor
                value={workflow}
                onChange={setWorkflow}
            />

            <button
                onClick={evaluatePipeline}
                disabled={loading || !workflow.trim()}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-medium hover:bg-blue-500 disabled:opacity-50"
            >
                {loading
                    ? <LoaderCircle size={18} className="animate-spin" />
                    : <Play size={18} />}

                {loading ? "Evaluating..." : "Evaluate Pipeline"}
            </button>

            <EvaluationResult result={result} />
        </div>
    );
}
