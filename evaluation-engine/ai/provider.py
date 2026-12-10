import os
import httpx
from dotenv import load_dotenv

load_dotenv()

BASE_URL = os.getenv(
    "OLLAMA_BASE_URL",
    "http://localhost:11434"
)

MODEL = os.getenv(
    "OLLAMA_MODEL",
    "qwen2.5-coder:3b"
)

def generate_response(prompt: str) -> str:
    response = httpx.post(
        f"{BASE_URL}/api/generate",
        json={
            "model": MODEL,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": 0.2,
                "num_predict": 2048,
                "seed": 42
            }
        },
        timeout=300.0
    )

    response.raise_for_status()
    return response.json()["response"].strip()
