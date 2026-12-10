import json
from ai.provider import generate_response
from ai.prompts import correction_prompt
from ai.generator import extract_yaml
from compare import evaluate

def correct_pipeline(workflow):
    findings = evaluate(workflow)

    prompt = correction_prompt(
        workflow,
        json.dumps(findings, indent=2)
    )

    response = generate_response(prompt)
    corrected = extract_yaml(response)

    return corrected
