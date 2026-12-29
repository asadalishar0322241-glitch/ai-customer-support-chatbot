"""Sends "Hello" to Groq with the app's key and model; prints the reply or the exact error.

Run from the backend folder:  .\\.venv\\Scripts\\python.exe test_groq.py
"""
import time

import httpx

from app.ai import API_URL, TIMEOUT
from app.api.admin import load_settings
from app.config import config
from app.database import SessionLocal

with SessionLocal() as db:
    model = load_settings(db).ai_model
key = config.groq_api_key.strip()
print(f"model: {model}\nGROQ_API_KEY: {f'set ({len(key)} characters)' if key else 'EMPTY'}")

start = time.perf_counter()
try:
    response = httpx.post(
        API_URL,
        headers={"Authorization": f"Bearer {key}"} if key else {},
        json={"model": model, "messages": [{"role": "user", "content": "Hello"}],
              "max_completion_tokens": 300, "reasoning_effort": "low"},
        timeout=TIMEOUT,
    )
    if response.status_code == 200:
        print("reply:", response.json()["choices"][0]["message"]["content"])
    else:
        print("ERROR", response.status_code, response.text[:600])
except httpx.HTTPError as e:
    print("ERROR", type(e).__name__, e)
print(f"time: {time.perf_counter() - start:.2f} s")
