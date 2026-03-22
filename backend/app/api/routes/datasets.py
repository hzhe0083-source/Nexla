from __future__ import annotations

from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Query

from ...schemas import (
    RecordDetailResponse,
    RecordIndexResponse,
    SuggestResponse,
    VideoPreviewResponse,
)
from ...services.dashboard_service import (
    load_dataset_payload,
    load_record_detail_payload,
    load_record_index_payload,
    load_video_preview_payload,
)
from ...services.dataset_catalog_service import suggest_datasets
from ..errors import to_hf_http_exception

router = APIRouter()


@router.get("/suggest", response_model=SuggestResponse)
async def suggest_dataset(query: str = Query(..., min_length=1)) -> SuggestResponse:
    try:
        suggestions = await suggest_datasets(query)
    except httpx.HTTPError as exc:
        raise to_hf_http_exception(
            exc,
            fallback_prefix="Hugging Face quicksearch failed",
        ) from exc

    return SuggestResponse(suggestions=suggestions)


@router.get("/dataset")
async def read_dataset(dataset: str = Query(..., min_length=3)) -> dict[str, Any]:
    try:
        return await load_dataset_payload(dataset)
    except httpx.HTTPError as exc:
        raise to_hf_http_exception(exc, dataset=dataset) from exc


@router.get("/videos", response_model=VideoPreviewResponse)
async def read_dataset_videos(
    dataset: str = Query(..., min_length=3),
    stream: str | None = Query(default=None),
    record_key_field: str | None = Query(default=None),
    record_key: str | None = Query(default=None),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=18, ge=1, le=48),
) -> VideoPreviewResponse:
    try:
        payload = await load_video_preview_payload(
            dataset=dataset,
            stream=stream,
            offset=offset,
            limit=limit,
            record_key_field=record_key_field,
            record_key=record_key,
        )
    except httpx.HTTPError as exc:
        raise to_hf_http_exception(exc, dataset=dataset) from exc

    return VideoPreviewResponse(**payload)


@router.get("/records", response_model=RecordIndexResponse)
async def read_dataset_record_index(
    dataset: str = Query(..., min_length=3),
) -> RecordIndexResponse:
    try:
        payload = await load_record_index_payload(dataset)
    except httpx.HTTPError as exc:
        raise to_hf_http_exception(exc, dataset=dataset) from exc
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=f"Record index load failed: {exc}") from exc

    return RecordIndexResponse(**payload)


@router.get("/record", response_model=RecordDetailResponse)
async def read_dataset_record_detail(
    dataset: str = Query(..., min_length=3),
    record_key: str = Query(..., min_length=1),
) -> RecordDetailResponse:
    try:
        payload = await load_record_detail_payload(dataset, record_key)
    except httpx.HTTPError as exc:
        raise to_hf_http_exception(exc, dataset=dataset) from exc
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=f"Record detail load failed: {exc}") from exc

    return RecordDetailResponse(**payload)
