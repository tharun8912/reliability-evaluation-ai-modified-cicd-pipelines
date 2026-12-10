import { toast } from "sonner";

export default function YamlEditor({
    title = "Workflow YAML",
    value,
    onChange
}) {
    async function uploadFile(event) {
        const file = event.target.files?.[0];

        if (!file) return;

        if (!/\.(yaml|yml)$/i.test(file.name)) {
            toast.error("Please select a YAML file");
            return;
        }

        if (file.size > 100000) {
            toast.error("File exceeds the size limit");
            return;
        }

        try {
            onChange(await file.text());
            toast.success("Workflow loaded");
        } catch {
            toast.error("Unable to read file");
        }
    }

    return (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">{title}</h2>

                <label className="cursor-pointer rounded-lg bg-slate-800 px-4 py-2 text-sm">
                    Upload YAML
                    <input
                        type="file"
                        accept=".yml,.yaml"
                        className="hidden"
                        onChange={uploadFile}
                    />
                </label>
            </div>

            <textarea
                value={value}
                onChange={event => onChange(event.target.value)}
                spellCheck={false}
                maxLength={100000}
                placeholder="Paste your GitHub Actions workflow here..."
                className="h-96 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 p-4 font-mono text-sm text-slate-200 outline-none focus:border-blue-500"
            />

            <p className="mt-2 text-xs text-slate-500">
                {value.length} characters
            </p>
        </section>
    );
}
