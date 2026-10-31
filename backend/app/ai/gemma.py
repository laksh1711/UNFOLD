from __future__ import annotations

from collections.abc import Iterator

from fastapi import HTTPException

from app.config import settings


def client():
    if not settings.gemini_api_key:
        raise HTTPException(
            503,
            "Gemma is not configured. Set GEMINI_API_KEY in backend/.env. "
            "CodeMap uses Google's hosted Gemma API; it does not run the model locally.",
        )
    from google import genai

    return genai.Client(api_key=settings.gemini_api_key)


def generate(prompt: str) -> str:
    response = client().models.generate_content(model=settings.gemma_model, contents=prompt)
    text = getattr(response, "text", None)
    if not text:
        raise HTTPException(502, "Gemma returned an empty response.")
    return text


def stream_generate(prompt: str) -> Iterator[str]:
    for chunk in client().models.generate_content_stream(model=settings.gemma_model, contents=prompt):
        text = getattr(chunk, "text", None)
        if text:
            yield text
