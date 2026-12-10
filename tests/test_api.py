from pathlib import Path

from fastapi.testclient import TestClient
from api import app

client = TestClient(app)

ROOT = Path(__file__).resolve().parents[1]

BASELINE = (
    ROOT / "benchmark/baseline/baseline.yml"
).read_text(encoding="utf-8")

MODIFIED = (
    ROOT / "benchmark/ai-modified/modified.yml"
).read_text(encoding="utf-8")


def test_health_endpoint():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_evaluate_endpoint():
    response = client.post(
        "/evaluate",
        json={"workflow": BASELINE}
    )

    assert response.status_code == 200
    assert response.json()["combined_score"] == 92.0


def test_compare_endpoint():
    response = client.post(
        "/compare",
        json={
            "original": BASELINE,
            "modified": MODIFIED
        }
    )

    assert response.status_code == 200
    assert response.json()["comparison_status"] == "REGRESSION"


def test_ai_status_endpoint():
    response = client.get("/ai/status")

    assert response.status_code == 200
    assert response.json()["provider"] == "ollama"


def test_actionlint_endpoint():
    response = client.post(
        "/validate/actionlint",
        json={"workflow": BASELINE}
    )

    assert response.status_code == 200
    assert response.json()["valid"] is True


def test_missing_request_body():
    response = client.post("/evaluate")

    assert response.status_code == 422


def test_empty_workflow():
    response = client.post(
        "/evaluate",
        json={"workflow": ""}
    )

    assert response.status_code == 422
