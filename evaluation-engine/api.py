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
