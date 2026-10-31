from __future__ import annotations

import logging
from collections.abc import Iterator

from fastapi import HTTPException

from app.config import settings


logger = logging.getLogger(__name__)


def client():
    if not settings.gemini_api_key:
        raise HTTPException(
            503,
            "Gemma is not configured. Set GEMINI_API_KEY in backend/.env. "
            "Unfold uses Google's hosted Gemma API; it does not run the model locally.",
        )
    from google import genai
    from google.genai import types

    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=settings.gemma_request_timeout_seconds * 1000),
    )


def generate(prompt: str) -> str:
    response = client().models.generate_content(model=settings.gemma_model, contents=prompt)
    text = getattr(response, "text", None)
    if not text:
        raise HTTPException(502, "Gemma returned an empty response.")
    return text


def stream_generate(prompt: str) -> Iterator[str]:
    with client() as gemma_client:
        for chunk in gemma_client.models.generate_content_stream(
            model=settings.gemma_model,
            contents=prompt,
        ):
            text = getattr(chunk, "text", None)
            if text:
                yield text


def stream_error_message(error: Exception) -> str:
    from google.genai.errors import APIError

    if isinstance(error, APIError):
        if error.code == 429:
            return "Gemma's request quota is currently unavailable. Check your Google AI Studio quota and try again."
        if error.code in {401, 403}:
            return "Gemma rejected the API key or model access. Check the backend's Google AI Studio configuration."
        if error.code == 404:
            return f"Gemma model '{settings.gemma_model}' is unavailable. Check GEMMA_MODEL in the backend configuration."
        if error.code >= 500:
            return "Google's Gemma service is temporarily unavailable. Try again shortly."
        return f"Gemma rejected the request (HTTP {error.code}). Check the model configuration and try again."
    if isinstance(error, TimeoutError) or "timeout" in error.__class__.__name__.lower():
        return "Gemma took too long to respond. Try again."

    logger.exception("Gemma chat generation failed")
    return "Gemma could not generate a response. Check the backend logs and try again."
