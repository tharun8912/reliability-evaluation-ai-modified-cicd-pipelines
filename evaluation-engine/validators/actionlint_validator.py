import os
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ACTIONLINT = Path(
    os.getenv("ACTIONLINT_PATH")
    or shutil.which("actionlint")
    or ROOT / "tools" / "actionlint" /
    ("actionlint.exe" if os.name == "nt" else "actionlint")
)


def validate_actionlint(content):
    if not ACTIONLINT.exists():
        return {
            "status": "UNAVAILABLE",
            "valid": None,
            "issues": ["actionlint is not installed"]
        }

    try:
        with tempfile.TemporaryDirectory() as directory:
            workflow = Path(directory) / "workflow.yml"
            workflow.write_text(content, encoding="utf-8")

            result = subprocess.run(
                [
                    str(ACTIONLINT),
                    "-no-color",
                    "-shellcheck=",
                    "-pyflakes=",
                    str(workflow)
                ],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30
            )

            return {
                "status": "COMPLETED" if result.returncode in (0, 1) else "ERROR",
                "valid": result.returncode == 0 if result.returncode in (0, 1) else None,
                "exit_code": result.returncode,
                "issues": [
                    line for line in
                    (result.stdout + result.stderr).splitlines()
                    if line.strip()
                ]
            }

    except (OSError, subprocess.TimeoutExpired) as error:
        return {
            "status": "ERROR",
            "valid": None,
            "issues": [str(error)]
        }
