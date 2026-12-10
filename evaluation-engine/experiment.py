from pathlib import Path
from ai.generator import generate_modified_pipeline
from ai.corrector import correct_pipeline
from compare import evaluate
from ai.provider import MODEL
import json
import time

baseline = Path(
    "benchmark/baseline/baseline.yml"
).read_text(encoding="utf-8")

print("Starting AI experiment...")
print("Model:", MODEL)

start = time.perf_counter()

modified = generate_modified_pipeline(
    baseline,
    "Optimize the CI pipeline for faster execution "
    "while preserving all required tests."
)

Path("benchmark/ai-modified").mkdir(
    parents=True, exist_ok=True
)

Path("benchmark/ai-modified/generated.yml").write_text(
    modified, encoding="utf-8"
)

print("AI-modified workflow generated.")

corrected = correct_pipeline(modified)

Path("benchmark/corrected").mkdir(
    parents=True, exist_ok=True
)

Path("benchmark/corrected/corrected.yml").write_text(
    corrected, encoding="utf-8"
)

print("AI correction generated.")

original_result = evaluate(baseline)
modified_result = evaluate(modified)
corrected_result = evaluate(corrected)

report = {
    "model": MODEL,
    "original": original_result,
    "ai_modified": modified_result,
    "ai_corrected": corrected_result,
    "modification_delta": round(
        modified_result["combined_score"]
        - original_result["combined_score"], 2
    ),
    "correction_delta": round(
        corrected_result["combined_score"]
        - modified_result["combined_score"], 2
    ),
    "experiment_duration_seconds": round(
        time.perf_counter() - start, 2
    )
}

Path("reports").mkdir(exist_ok=True)

Path("reports/ai-experiment.json").write_text(
    json.dumps(report, indent=4),
    encoding="utf-8"
)

print("\nEXPERIMENT RESULTS")
print("-" * 40)
print("Original:", original_result["combined_score"])
print("AI Modified:", modified_result["combined_score"])
print("AI Corrected:", corrected_result["combined_score"])
print("Modification Delta:", report["modification_delta"])
print("Correction Delta:", report["correction_delta"])
print("Duration:", report["experiment_duration_seconds"])
print("Report: reports/ai-experiment.json")
