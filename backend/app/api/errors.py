from __future__ import annotations

import httpx
from fastapi import HTTPException


def map_hf_status_to_message(status: int, dataset: str | None = None) -> str:
    target = f" for dataset '{dataset}'" if dataset else ""
    if status == 401:
        return (
            f"Hugging Face rejected the request with 401{target}. "
            "This dataset may require authentication. If needed, set the HF_TOKEN environment variable."
        )
    if status == 403:
        return (
            f"Hugging Face rejected the request with 403{target}. "
            "This dataset may be gated or private, and your token may not have access."
        )
    if status == 404:
        return f"dataset not found: {dataset}" if dataset else "resource not found"
    return f"Hugging Face request failed with status {status}{target}"


def to_hf_http_exception(
    exc: httpx.HTTPError,
    *,
    dataset: str | None = None,
    fallback_prefix: str = "Hugging Face request failed",
) -> HTTPException:
    if isinstance(exc, httpx.HTTPStatusError):
        upstream_status = exc.response.status_code
        response_status = 404 if upstream_status == 404 and dataset else 502
        return HTTPException(
            status_code=response_status,
            detail=map_hf_status_to_message(upstream_status, dataset),
        )

    return HTTPException(status_code=502, detail=f"{fallback_prefix}: {exc}")
