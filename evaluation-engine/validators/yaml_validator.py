import yaml

def validate_yaml(content: str) -> dict:
    try:
        data = yaml.safe_load(content)

        if not isinstance(data, dict):
            return {
                "valid": False,
                "error": "Workflow must be a YAML mapping"
            }

        return {
            "valid": True,
            "error": None
        }

    except yaml.YAMLError as error:
        return {
            "valid": False,
            "error": str(error)
        }
