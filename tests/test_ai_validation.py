import pytest
import api

from fastapi.testclient import TestClient

client = TestClient(api.app)


@pytest.mark.parametrize(
    "endpoint",
    ["/ai/generate", "/ai/correct"]
)
@pytest.mark.parametrize(
    "workflow",
    [
        "Get-Content baseline.yml",
        "name: [invalid",
        "name: Missing jobs",
        "- invalid workflow"
    ]
)
def test_invalid_ai_input(endpoint, workflow, monkeypatch):

    def unexpected_ai_call(*args, **kwargs):
        pytest.fail("AI must not receive invalid workflow input")

    monkeypatch.setattr(
        api,
        "generate_modified_pipeline",
        unexpected_ai_call
    )

    monkeypatch.setattr(
        api,
        "correct_pipeline",
        unexpected_ai_call
    )

    payload = {"workflow": workflow}

    if endpoint == "/ai/generate":
        payload["instruction"] = "Optimize pipeline"

    response = client.post(endpoint, json=payload)

    assert response.status_code == 422
