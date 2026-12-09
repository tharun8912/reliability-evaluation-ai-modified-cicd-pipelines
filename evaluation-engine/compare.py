from main import evaluate_pipeline
from validators.functional_validator import validate_functional_policy
import json
import sys
from pathlib import Path

def evaluate(content):
    result = evaluate_pipeline(content)
    functional = validate_functional_policy(content)

    result["functional_policy"] = functional

    result["combined_score"] = round(
        result["static_score"] * 0.8
        + (20 if functional["valid"] else 0),
        2
    )

    return result

def compare_pipelines(original, modified):
    baseline = evaluate(original)
    candidate = evaluate(modified)

    difference = round(
        candidate["combined_score"]
        - baseline["combined_score"],
        2
    )

    if difference > 0:
        status = "IMPROVED"
    elif difference < 0:
        status = "REGRESSION"
    else:
        status = "UNCHANGED"

    return {
        "original": baseline,
        "modified": candidate,
        "score_difference": difference,
        "comparison_status": status
    }

if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: python compare.py original.yml modified.yml")
        sys.exit(1)

    original = Path(sys.argv[1]).read_text(encoding="utf-8")
    modified = Path(sys.argv[2]).read_text(encoding="utf-8")

    result = compare_pipelines(original, modified)
    print(json.dumps(result, indent=4))
