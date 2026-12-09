import re
import yaml

def analyze_security(content: str) -> dict:
    issues = []

    try:
        data = yaml.load(content, Loader=yaml.BaseLoader)
    except yaml.YAMLError as error:
        return {"valid": False, "issues": [str(error)]}

    if not isinstance(data, dict):
        return {"valid": False, "issues": ["Invalid workflow"]}

    def check_permissions(permissions, location):
        if permissions == "write-all":
            issues.append({
                "severity": "HIGH",
                "message": f"{location}: Excessive write permissions"
            })

        elif permissions is None:
            issues.append({
                "severity": "MEDIUM",
                "message": f"{location}: Permissions not explicitly defined"
            })

    permissions = data.get("permissions")
    check_permissions(permissions, "Workflow")

    jobs = data.get("jobs", {})

    if not isinstance(jobs, dict):
        return {"valid": False, "issues": issues}

    for name, job in jobs.items():
        if not isinstance(job, dict):
            continue

        if "permissions" in job:
            check_permissions(job["permissions"], name)

        if "uses" in job:
            continue

        if "timeout-minutes" not in job:
            issues.append({
                "severity": "MEDIUM",
                "message": f"{name}: Missing explicit timeout"
            })

        steps = job.get("steps", [])

        if not isinstance(steps, list):
            continue

        for step in steps:
            if not isinstance(step, dict):
                continue

            action = step.get("uses")

            if isinstance(action, str) and not action.startswith("./"):
                if not re.search(r"@[a-fA-F0-9]{40}$", action):
                    issues.append({
                        "severity": "MEDIUM",
                        "message": f"Action not SHA-pinned: {action}"
                    })

    return {
        "valid": len(issues) == 0,
        "issues": issues
    }
