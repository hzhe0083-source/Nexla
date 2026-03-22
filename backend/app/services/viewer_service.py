from __future__ import annotations

from typing import Any

from algorithms.viewer import build_viewer_url, serialize_filter_value

from ..core.config import HF_DATASET_VIEWER_BASE_URL
from .hf_client import fetch_json


async def fetch_dataset_viewer_split(dataset: str) -> tuple[str, str]:
    payload = await fetch_json(build_viewer_url(HF_DATASET_VIEWER_BASE_URL, "splits", dataset=dataset))
    splits = payload.get("splits", [])
    if not splits:
        raise ValueError(f"No dataset viewer splits found for {dataset}")

    first_split = splits[0]
    return str(first_split["config"]), str(first_split["split"])


async def fetch_dataset_viewer_rows(
    dataset: str,
    config: str,
    split: str,
    offset: int = 0,
    length: int = 100,
) -> dict[str, Any]:
    return await fetch_json(
        build_viewer_url(
            HF_DATASET_VIEWER_BASE_URL,
            "rows",
            dataset=dataset,
            config=config,
            split=split,
            offset=offset,
            length=length,
        )
    )


async def fetch_dataset_viewer_filtered_rows(
    dataset: str,
    config: str,
    split: str,
    record_key_field: str,
    record_key: str,
    record_key_dtype: str | None = None,
    offset: int = 0,
    length: int = 100,
) -> dict[str, Any]:
    where_clause = f'"{record_key_field}"={serialize_filter_value(record_key, record_key_dtype)}'
    return await fetch_json(
        build_viewer_url(
            HF_DATASET_VIEWER_BASE_URL,
            "filter",
            dataset=dataset,
            config=config,
            split=split,
            where=where_clause,
            offset=offset,
            length=length,
        )
    )
