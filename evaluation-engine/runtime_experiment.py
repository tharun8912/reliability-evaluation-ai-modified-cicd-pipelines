import json
from pathlib import Path
from execution.runner import execute_sample_tests

result = execute_sample_tests()

Path("reports").mkdir(exist_ok=True)

Path("reports/runtime-report.json").write_text(
    json.dumps(result, indent=4),
    encoding="utf-8"
)

print(json.dumps(result, indent=4))
