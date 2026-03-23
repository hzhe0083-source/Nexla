from __future__ import annotations

import asyncio
import logging
from typing import Any

import httpx

from ..core.config import HF_TOKEN

logger = logging.getLogger(__name__)
RETRYABLE_STATUS_CODES = {408, 429, 500, 502, 503, 504}
RETRY_DELAYS_SECONDS = (0.25, 0.6)


def build_headers() -> dict[str, str]:
    headers = {
        "User-Agent": "Nexla/1.0",
    }
    if HF_TOKEN:
        headers["Authorization"] = f"Bearer {HF_TOKEN}"
    return headers


def should_retry(exc: httpx.HTTPError) -> bool:
    if isinstance(exc, httpx.HTTPStatusError):
        return exc.response.status_code in RETRYABLE_STATUS_CODES
    return isinstance(exc, httpx.RequestError)


async def fetch_with_retry(client: httpx.AsyncClient, url: str) -> httpx.Response:
    attempts = len(RETRY_DELAYS_SECONDS) + 1

    for attempt in range(1, attempts + 1):
        try:
            response = await client.get(url)
            response.raise_for_status()
            return response
        except httpx.HTTPError as exc:
            if not should_retry(exc) or attempt == attempts:
                raise

            delay_seconds = RETRY_DELAYS_SECONDS[attempt - 1]
            logger.warning(
                "Transient Hugging Face request failure for %s on attempt %s/%s: %s. Retrying in %.2fs.",
                url,
                attempt,
                attempts,
                exc,
                delay_seconds,
            )
            await asyncio.sleep(delay_seconds)

    raise RuntimeError(f"Unreachable retry loop for {url}")


async def fetch_json(url: str) -> Any:
    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers=build_headers(),
    ) as client:
        response = await fetch_with_retry(client, url)
        return response.json()


async def fetch_text(url: str) -> str:
    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers=build_headers(),
    ) as client:
        response = await fetch_with_retry(client, url)
        return response.text


async def fetch_bytes(url: str) -> bytes:
    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers=build_headers(),
    ) as client:
        response = await fetch_with_retry(client, url)
        return response.content
