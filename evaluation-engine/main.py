from pathlib import Path
from validators.yaml_validator import validate_yaml
from validators.workflow_validator import validate_workflow
from security.security_analyzer import analyze_security
import json
import sys

def evaluate_pipeline(content: str) -> dict:
    syntax = validate_yaml(content)

    if not syntax["valid"]:
        return {
            "syntax": syntax,
            "workflow": None,
            "security": None,
            "static_score": 0
        }

    workflow = validate_workflow(content)
    security = analyze_security(content)

    syntax_score = 30
    workflow_score = 40 if workflow["valid"] else 0

    penalty = sum(
        15 if issue["severity"] == "HIGH" else 5
        for issue in security["issues"]
        if isinstance(issue, dict)
    )

    security_score = max(0, 30 - penalty)

    return {
        "syntax": syntax,
        "workflow": workflow,
        "security": security,
        "static_score": syntax_score + workflow_score + security_score,
        "execution_verified": False
    }

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python main.py <workflow.yml>")
        sys.exit(1)

    content = Path(sys.argv[1]).read_text(encoding="utf-8")
    print(json.dumps(evaluate_pipeline(content), indent=4))
