import { useState } from "react";
import { Sparkles, LoaderCircle, Download, Copy } from "lucide-react";
import { toast } from "sonner";
import YamlEditor from "../components/editor/YamlEditor";
import EvaluationResult from "../components/ui/EvaluationResult";
import { pipelineAPI } from "../services/api";

export default function AIPipeline({ mode }) {
    const isGeneration = mode === "generate";

    const [workflow, setWorkflow] = useState("");
    const [instruction, setInstruction] = useState(
        "Optimize the CI pipeline while preserving all required tests."
    );
    const [result, setResult] = useState(null);
    const [loading, setLoading] = useState(false);

    async function processWorkflow() {
        if (!workflow.trim()) {
            toast.error("Workflow YAML is required");
            return;
        }

        if (isGeneration && !instruction.trim()) {
            toast.error("Modification instruction is required");
            return;
        }

        setLoading(true);
        setResult(null);

        try {
            const response = isGeneration
                ? await pipelineAPI.generate(workflow, instruction)
                : await pipelineAPI.correct(workflow);

            setResult(response.data);

            if (response.data.persisted) {
                toast.success("AI processing completed and saved");
            } else {
                toast.warning("AI processing completed but report not saved");
            }
        } catch (error) {
            toast.error(
                error.response?.data?.error ||
                "AI processing failed. Check Ollama and backend services."
            );
        } finally {
            setLoading(false);
        }
    }

    const output = result
        ? isGeneration
            ? result.generated_workflow
            : result.corrected_workflow
        : "";

    const before = result
        ? isGeneration
            ? result.original_evaluation
            : result.before
        : null;

    const after = result
        ? isGeneration
            ? result.modified_evaluation
            : result.after
        : null;

    async function copyWorkflow() {
        try {
            await navigator.clipboard.writeText(output);
            toast.success("Workflow copied");
        } catch {
            toast.error("Unable to copy workflow");
        }
    }

    function downloadWorkflow() {
        const blob = new Blob(
            [output],
            { type: "text/yaml;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = isGeneration
            ? "ai-generated.yml"
            : "ai-corrected.yml";

        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    return (
        <div className="space-y-6 p-6">
            <div>
                <h1 className="text-3xl font-bold">
                    {isGeneration
                        ? "AI Pipeline Generation"
                        : "AI Pipeline Correction"}
                </h1>

                <p className="mt-2 text-slate-400">
                    {isGeneration
                        ? "Modify CI/CD workflows using a local language model."
                        : "Generate suggested fixes for detected workflow policy violations."}
                </p>
            </div>

            <YamlEditor
                title="Input Workflow"
                value={workflow}
                onChange={setWorkflow}
            />

            {isGeneration && (
                <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                    <h2 className="mb-3 font-semibold">
                        Modification Instruction
                    </h2>

                    <textarea
                        value={instruction}
                        onChange={e => setInstruction(e.target.value)}
                        maxLength={5000}
                        className="h-28 w-full rounded-lg border border-slate-700 bg-slate-950 p-4 outline-none focus:border-blue-500"
                    />
                </section>
            )}

            <button
                onClick={processWorkflow}
                disabled={
                    loading ||
                    !workflow.trim() ||
                    (isGeneration && !instruction.trim())
                }
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-medium hover:bg-blue-500 disabled:opacity-50"
            >
                {loading
                    ? <LoaderCircle size={18} className="animate-spin" />
                    : <Sparkles size={18} />}

                {loading
                    ? "AI Processing..."
                    : isGeneration
                        ? "Generate Modified Pipeline"
                        : "Correct Pipeline"}
            </button>

            {loading && (
                <p className="text-sm text-slate-400">
                    The local AI model is processing your workflow.
                    This may take several minutes.
                </p>
            )}

            {result && (
                <>
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        Model: {result.model}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                            <p className="text-slate-400">
                                Before Score
                            </p>
                            <p className="mt-3 text-4xl font-bold">
                                {before.combined_score}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                            <p className="text-slate-400">
                                After Score
                            </p>
                            <p className="mt-3 text-4xl font-bold">
                                {after.combined_score}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                            <p className="text-slate-400">
                                Score Difference
                            </p>

                            <p className={`mt-3 text-4xl font-bold ${
                                result.score_difference > 0
                                    ? "text-emerald-400"
                                    : result.score_difference < 0
                                        ? "text-red-400"
                                        : "text-slate-300"
                            }`}>
                                {result.score_difference > 0 ? "+" : ""}
                                {result.score_difference}
                            </p>
                        </div>
                    </div>

                    <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-xl font-semibold">
                                AI Output Workflow
                            </h2>

                            <div className="flex gap-2">
                                <button
                                    onClick={copyWorkflow}
                                    className="flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2"
                                >
                                    <Copy size={16} /> Copy
                                </button>

                                <button
                                    onClick={downloadWorkflow}
                                    className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2"
                                >
                                    <Download size={16} /> Download
                                </button>
                            </div>
                        </div>

                        <pre className="max-h-[500px] overflow-auto rounded-lg bg-slate-950 p-4 text-sm">
                            {output}
                        </pre>
                    </section>

                    <div className="grid gap-5 xl:grid-cols-2">
                        <div>
                            <h2 className="mb-4 text-xl font-semibold">
                                Before Evaluation
                            </h2>
                            <EvaluationResult result={before} />
                        </div>

                        <div>
                            <h2 className="mb-4 text-xl font-semibold">
                                After Evaluation
                            </h2>
                            <EvaluationResult result={after} />
                        </div>
                    </div>

                    <p className="text-sm text-amber-400">
                        AI-generated workflows are advisory suggestions.
                        Review and validate them before deployment.
                        Policy scores do not establish runtime reliability.
                    </p>
                </>
            )}
        </div>
    );
}
