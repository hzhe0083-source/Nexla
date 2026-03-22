from __future__ import annotations

from typing import Any

import httpx

from ..core.config import HF_TOKEN


def build_headers() -> dict[str, str]:
    headers = {
        "User-Agent": "Nexla/1.0",
    }
    if HF_TOKEN:
        headers["Authorization"] = f"Bearer {HF_TOKEN}"
    return headers


async def fetch_json(url: str) -> Any:
    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers=build_headers(),
    ) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.json()


async def fetch_text(url: str) -> str:
    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers=build_headers(),
    ) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.text


async def fetch_bytes(url: str) -> bytes:
    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers=build_headers(),
    ) as client:
        response = await client.get(url)
        response.raise_for_status()
        return response.content
