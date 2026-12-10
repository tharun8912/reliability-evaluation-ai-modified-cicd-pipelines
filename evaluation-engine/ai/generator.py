import re
from ai.provider import generate_response
from ai.prompts import modification_prompt

def extract_yaml(response):
    match = re.search(
        r"```(?:yaml|yml)?\s*\n(.*?)```",
        response,
        re.DOTALL | re.IGNORECASE
    )

    if match:
        return match.group(1).strip()

    return response.strip()

def generate_modified_pipeline(workflow, instruction):
    prompt = modification_prompt(
        workflow,
        instruction
    )

    response = generate_response(prompt)

    return extract_yaml(response)
