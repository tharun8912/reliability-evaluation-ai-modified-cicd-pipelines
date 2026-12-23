from fastapi import FastAPI
from pydantic import BaseModel, Field
from compare import evaluate, compare_pipelines

app = FastAPI(
    title="CI/CD Reliability Evaluation API",
    description="Evaluation of AI-modified CI/CD pipelines",
    version="1.0.0"
)

class PipelineRequest(BaseModel):
    workflow: str = Field(min_length=1, max_length=100000)

class ComparisonRequest(BaseModel):
    original: str = Field(min_length=1, max_length=100000)
    modified: str = Field(min_length=1, max_length=100000)

@app.get("/")
def root():
    return {
        "project": "Reliability Evaluation of AI-Modified CI/CD Pipelines",
        "version": "1.0.0",
        "status": "running"
    }

@app.get("/health")
def health():
    return {"status": "healthy"}

@app.post("/evaluate")
def evaluate_workflow(request: PipelineRequest):
    return evaluate(request.workflow)

@app.post("/compare")
def compare_workflows(request: ComparisonRequest):
    return compare_pipelines(
        request.original,
        request.modified
    )

from ai.generator import generate_modified_pipeline
from ai.corrector import correct_pipeline
from ai.provider import MODEL
from compare import evaluate
from fastapi import HTTPException
from pydantic import BaseModel, Field


class GenerationRequest(BaseModel):
    workflow: str = Field(
        min_length=1,
        max_length=100000
    )
    instruction: str = Field(
        min_length=1,
        max_length=5000
    )


class CorrectionRequest(BaseModel):
    workflow: str = Field(
        min_length=1,
        max_length=100000
    )


@app.get("/ai/status")
def ai_status():
    return {
        "provider": "ollama",
        "model": MODEL,
        "execution_enabled": False
    }



from validators.yaml_validator import validate_yaml
from validators.workflow_validator import validate_workflow


def require_valid_workflow(workflow: str):
    syntax = validate_yaml(workflow)

    if not syntax.get("valid"):
        raise HTTPException(
            status_code=422,
            detail="Invalid YAML: provide a valid workflow mapping."
        )

    structure = validate_workflow(workflow)

    if not structure.get("valid"):
        raise HTTPException(
            status_code=422,
            detail="Invalid GitHub Actions workflow structure."
        )


@app.post("/ai/generate")
def ai_generate(request: GenerationRequest):
    require_valid_workflow(request.workflow)
    try:
        modified = generate_modified_pipeline(
            request.workflow,
            request.instruction
        )

        original_result = evaluate(
            request.workflow
        )
        modified_result = evaluate(modified)

        return {
            "model": MODEL,
            "generated_workflow": modified,
            "original_evaluation": original_result,
            "modified_evaluation": modified_result,
            "score_difference": round(
                modified_result["combined_score"]
                - original_result["combined_score"],
                2
            )
        }

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="AI generation or evaluation failed"
        )


@app.post("/ai/correct")
def ai_correct(request: CorrectionRequest):
    require_valid_workflow(request.workflow)
    try:
        corrected = correct_pipeline(
            request.workflow
        )

        before = evaluate(request.workflow)
        after = evaluate(corrected)

        return {
            "model": MODEL,
            "corrected_workflow": corrected,
            "before": before,
            "after": after,
            "score_difference": round(
                after["combined_score"]
                - before["combined_score"],
                2
            )
        }

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="AI correction or evaluation failed"
        )


from execution.runner import execute_sample_tests


@app.post("/execution/test")
def execution_test():
    return execute_sample_tests()


from validators.actionlint_validator import validate_actionlint


@app.post("/validate/actionlint")
def actionlint_check(request: PipelineRequest):
    return validate_actionlint(request.workflow)


from security.external_scanners import scan_workflow
@app.post("/security/scan")
def external_security_scan(request: PipelineRequest):
    require_valid_workflow(request.workflow)
    return scan_workflow(request.workflow)