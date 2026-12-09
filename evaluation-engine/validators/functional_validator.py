import yaml
import re

def validate_functional_policy(content: str) -> dict:
    issues = []

    try:
        data = yaml.load(content, Loader=yaml.BaseLoader)
    except yaml.YAMLError:
        return {"valid": False, "issues": ["Invalid YAML"]}

    if not isinstance(data, dict):
        return {"valid": False, "issues": ["Invalid workflow"]}

    commands = []
    jobs = data.get("jobs", {})

    if isinstance(jobs, dict):
        for job in jobs.values():
            if not isinstance(job, dict):
                continue

            steps = job.get("steps", [])

            if not isinstance(steps, list):
                continue

            for step in steps:
                if isinstance(step, dict):
                    command = step.get("run", "")
                    if isinstance(command, str):
                        commands.append(command)

    if not any(
        re.search(r"\bpytest\b", command)
        and not re.search(r"\bpip\s+install\b", command)
        for command in commands
    ):
        issues.append("Required pytest execution step not detected")

    return {
        "valid": not issues,
        "issues": issues,
        "commands": commands
    }
