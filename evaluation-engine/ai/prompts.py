def modification_prompt(workflow, instruction):
    return f"""
You are a senior DevOps engineer.

Modify the GitHub Actions workflow according to
the requested instruction.

Preserve the intended build and test behavior.
Do not introduce secrets or excessive permissions.
Do not invent dependency files or action commit SHAs.

Return only the complete YAML workflow.
Do not include Markdown or explanations.

Instruction:
{instruction}

Original workflow:
{workflow}
"""

def correction_prompt(workflow, findings):
    return f"""
You are a DevOps reliability engineer.

Correct the following GitHub Actions workflow
using the evaluation findings.

Preserve the intended application behavior.
Use Python 3.12 for this benchmark.
Ensure pytest runs against sample-app/.
Use explicit least-privilege permissions.
Add appropriate job timeouts.
Do not invent action commit SHAs.

Return only the complete corrected YAML.
Do not include Markdown or explanations.

Evaluation findings:
{findings}

Workflow:
{workflow}
"""
