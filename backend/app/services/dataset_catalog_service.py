from __future__ import annotations

from typing import Any
from urllib.parse import quote

from algorithms.viewer import extract_dataset_identity

from ..core.config import HF_BASE_URL
from .hf_client import fetch_json, fetch_text


async def suggest_datasets(query: str) -> list[str]:
    url = f"{HF_BASE_URL}/api/quicksearch?q={quote(query, safe='')}&type=dataset"
    payload = await fetch_json(url)
    return [item.get("id") for item in payload.get("datasets", []) if item.get("id")][:10]


async def fetch_dataset_metadata(dataset: str) -> dict[str, Any]:
    normalized_dataset, encoded_dataset = extract_dataset_identity(dataset)
    metadata_url = f"{HF_BASE_URL}/api/datasets/{encoded_dataset}"
    metadata = await fetch_json(metadata_url)
    actual_dataset = str(metadata.get("id") or normalized_dataset)
    return {
        "requested_dataset": normalized_dataset,
        "dataset": actual_dataset,
        "encoded_dataset": quote(actual_dataset, safe="/"),
        "metadata": metadata,
    }


async def fetch_dataset_bundle(dataset: str) -> dict[str, Any]:
    metadata_bundle = await fetch_dataset_metadata(dataset)
    dataset_id = metadata_bundle["dataset"]
    encoded_dataset = metadata_bundle["encoded_dataset"]
    quicksearch_url = (
        f"{HF_BASE_URL}/api/quicksearch?q={quote(dataset_id, safe='')}&type=dataset"
    )
    info_url = f"{HF_BASE_URL}/datasets/{encoded_dataset}/resolve/main/meta/info.json"
    readme_url = f"{HF_BASE_URL}/datasets/{encoded_dataset}/resolve/main/README.md"

    try:
        info = await fetch_json(info_url)
    except Exception:
        info = {}

    try:
        readme_text = await fetch_text(readme_url)
    except Exception:
        readme_text = ""

    try:
        quicksearch = await fetch_json(quicksearch_url)
    except Exception:
        quicksearch = {"datasets": []}

    return {
        "dataset": dataset_id,
        "metadata": metadata_bundle["metadata"],
        "info": info,
        "readme_text": readme_text,
        "quicksearch": quicksearch,
        "encoded_dataset": encoded_dataset,
        "info_url": info_url,
        "readme_url": readme_url,
    }
