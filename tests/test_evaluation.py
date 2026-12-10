from pathlib import Path

from validators.yaml_validator import validate_yaml
from validators.workflow_validator import validate_workflow
from validators.functional_validator import validate_functional_policy
from validators.actionlint_validator import validate_actionlint
from security.security_analyzer import analyze_security
from compare import evaluate, compare_pipelines

ROOT = Path(__file__).resolve().parents[1]

BASELINE = (
    ROOT / "benchmark/baseline/baseline.yml"
).read_text(encoding="utf-8")

MODIFIED = (
    ROOT / "benchmark/ai-modified/modified.yml"
).read_text(encoding="utf-8")


def test_valid_yaml():
    assert validate_yaml(BASELINE)["valid"] is True


def test_invalid_yaml():
    assert validate_yaml("jobs: [")["valid"] is False


def test_empty_yaml():
    assert validate_yaml("")["valid"] is False


def test_yaml_list_rejected():
    assert validate_yaml("- item1\n- item2")["valid"] is False


def test_valid_workflow():
    assert validate_workflow(BASELINE)["valid"] is True


def test_missing_jobs():
    content = "name: Test\non: push"
    assert validate_workflow(content)["valid"] is False


def test_missing_trigger():
    content = """
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo hello
"""
    assert validate_workflow(content)["valid"] is False


def test_required_tests_present():
    result = validate_functional_policy(BASELINE)
    assert result["valid"] is True


def test_required_tests_missing():
    result = validate_functional_policy(MODIFIED)
    assert result["valid"] is False


def test_excessive_permissions():
    content = BASELINE.replace(
        "permissions:\n  contents: read",
        "permissions: write-all"
    )

    result = analyze_security(content)

    assert any(
        issue["severity"] == "HIGH"
        for issue in result["issues"]
    )


def test_unpinned_actions_detected():
    result = analyze_security(BASELINE)

    assert any(
        "SHA-pinned" in issue["message"]
        for issue in result["issues"]
    )


def test_missing_timeout_detected():
    result = analyze_security(MODIFIED)

    assert any(
        "timeout" in issue["message"].lower()
        for issue in result["issues"]
    )


def test_baseline_score():
    assert evaluate(BASELINE)["combined_score"] == 92.0


def test_modified_score():
    assert evaluate(MODIFIED)["combined_score"] == 68.0


def test_pipeline_regression():
    result = compare_pipelines(BASELINE, MODIFIED)

    assert result["comparison_status"] == "REGRESSION"
    assert result["score_difference"] == -24.0


def test_pipeline_improvement():
    result = compare_pipelines(MODIFIED, BASELINE)

    assert result["comparison_status"] == "IMPROVED"
    assert result["score_difference"] == 24.0


def test_pipeline_unchanged():
    result = compare_pipelines(BASELINE, BASELINE)

    assert result["comparison_status"] == "UNCHANGED"
    assert result["score_difference"] == 0.0


def test_actionlint_valid_workflow():
    result = validate_actionlint(BASELINE)
    assert result["valid"] is True


def test_actionlint_invalid_workflow():
    content = """
name: Invalid Pipeline
on: push
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - name: Invalid step
        invalid-property: true
"""

    result = validate_actionlint(content)
    assert result["valid"] is False
    assert len(result["issues"]) > 0
