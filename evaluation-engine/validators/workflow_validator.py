import yaml

def validate_workflow(content: str) -> dict:
    issues = []

    try:
        data = yaml.load(content, Loader=yaml.BaseLoader)
    except yaml.YAMLError as error:
        return {"valid": False, "issues": [str(error)]}

    if not isinstance(data, dict):
        return {
            "valid": False,
            "issues": ["Invalid workflow structure"]
        }

    if "on" not in data:
        issues.append("Missing workflow trigger")

    jobs = data.get("jobs")

    if not isinstance(jobs, dict) or not jobs:
        issues.append("Missing or invalid jobs section")
    else:
        for job_name, job in jobs.items():
            if not isinstance(job, dict):
                issues.append(f"Job {job_name}: Invalid configuration")
                continue

            if "uses" in job:
                continue

            if "runs-on" not in job:
                issues.append(f"Job {job_name}: Missing runner")

            steps = job.get("steps")

            if not isinstance(steps, list) or not steps:
                issues.append(f"Job {job_name}: Missing steps")

    return {
        "valid": len(issues) == 0,
        "issues": issues
    }
