import json
import os
import subprocess
import tempfile
from pathlib import Path
def run_scanner(command, name):
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=120
        )
        if result.returncode not in (0, 1):
            return {
                "scanner": name,
                "status": "ERROR",
                "verified": False
            }
        data = json.loads(result.stdout)
        return {
            "scanner": name,
            "status": "COMPLETED",
            "verified": True,
            "report": data
        }
    except (OSError, subprocess.TimeoutExpired, ValueError):
        return {
            "scanner": name,
            "status": "UNVERIFIED",
            "verified": False
        }
def scan_workflow(workflow):
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        workflows = root / ".github" / "workflows"
        workflows.mkdir(parents=True)
        target = workflows / "pipeline.yml"
        target.write_text(workflow, encoding="utf-8")
        checkov = run_scanner([
            os.getenv("CHECKOV_PATH", "/opt/checkov/bin/checkov"),
            "--file", str(target),
            "--framework", "github_actions",
            "--output", "json",
            "--quiet",
            "--skip-download",
            "--soft-fail"
        ], "Checkov")
        trivy = run_scanner([
            os.getenv("TRIVY_PATH", "/usr/local/bin/trivy"),
            "config",
            "--format", "json",
            "--skip-check-update",
            "--offline-scan",
            str(root)
        ], "Trivy")
        return {
            "mode": "STATIC_CONFIGURATION_SCAN",
            "workflow_execution_verified": False,
            "scanners": [checkov, trivy]
        }
