import subprocess
import time
import uuid


def execute_sample_tests():
    container_name = "pipetrust-" + uuid.uuid4().hex[:12]

    command = [
        "docker", "run", "--rm",
        "--name", container_name,
        "--network", "none",
        "--memory", "512m",
        "--cpus", "1",
        "--pids-limit", "64",
        "--read-only",
        "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "pipetrust-runner:1.0"
    ]

    start = time.perf_counter()

    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=60
        )

        return {
            "status": "PASSED" if result.returncode == 0 else "FAILED",
            "exit_code": result.returncode,
            "duration_seconds": round(
                time.perf_counter() - start, 2
            ),
            "stdout": result.stdout,
            "stderr": result.stderr,
            "execution_mode": "controlled_sample_tests",
            "workflow_execution_verified": False
        }

    except subprocess.TimeoutExpired:
        return {
            "status": "TIMEOUT",
            "exit_code": None,
            "duration_seconds": round(
                time.perf_counter() - start, 2
            ),
            "workflow_execution_verified": False
        }

    except OSError as error:
        return {
            "status": "ERROR",
            "error": str(error),
            "workflow_execution_verified": False
        }

    finally:
        try:
            subprocess.run(
                ["docker", "rm", "-f", container_name],
                capture_output=True,
                timeout=10
            )
        except (OSError, subprocess.TimeoutExpired):
            pass
