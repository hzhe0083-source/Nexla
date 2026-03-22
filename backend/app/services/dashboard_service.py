from __future__ import annotations

from typing import Any

from algorithms.datasets import build_dashboard_payload
from algorithms.joints import build_joint_trajectory_payload
from algorithms.records import apply_single_task_fallback, build_record_context
from algorithms.videos import build_record_video_matches, build_video_preview_payload
from algorithms.viewer import detect_record_key_field, extract_viewer_features

from ..core.config import HF_BASE_URL
from .dataset_catalog_service import fetch_dataset_bundle, fetch_dataset_metadata
from .hf_client import fetch_json
from .record_selector_service import load_episode_video_metadata, load_record_selector_payload
from .viewer_service import (
    fetch_dataset_viewer_filtered_rows,
    fetch_dataset_viewer_rows,
    fetch_dataset_viewer_split,
)


def build_dataset_info_url(encoded_dataset: str) -> str:
    return f"{HF_BASE_URL}/datasets/{encoded_dataset}/resolve/main/meta/info.json"


async def fetch_dataset_info(encoded_dataset: str) -> dict[str, Any]:
    try:
        return await fetch_json(build_dataset_info_url(encoded_dataset))
    except Exception:
        return {}


def extract_task_description_from_row(row: dict[str, Any]) -> str | None:
    if not row:
        return None

    instruction_values: list[str] = []
    instruction_index = 1
    while True:
        key = (
            "language_instruction"
            if instruction_index == 1
            else f"language_instruction_{instruction_index}"
        )
        value = row.get(key)
        if value is None:
            break
        text = str(value).strip()
        if text:
            instruction_values.append(text)
        instruction_index += 1

    if instruction_values:
        return "\n".join(instruction_values)

    for key in ("task", "task_description", "instruction", "goal", "prompt"):
        value = row.get(key)
        if value is None:
            continue
        text = str(value).strip()
        if text:
            return text

    return None


async def fetch_complete_filtered_rows(
    *,
    dataset: str,
    config: str,
    split: str,
    record_key_field: str,
    record_key: str,
    record_key_dtype: str | None,
    initial_payload: dict[str, Any],
    page_size: int = 100,
) -> list[dict[str, Any]]:
    rows = list(initial_payload.get("rows", []))
    total_rows = int(initial_payload.get("num_rows_total", len(rows)) or len(rows))
    offset = len(rows)

    while offset < total_rows:
        try:
            payload = await fetch_dataset_viewer_filtered_rows(
                dataset=dataset,
                config=config,
                split=split,
                record_key_field=record_key_field,
                record_key=record_key,
                record_key_dtype=record_key_dtype,
                offset=offset,
                length=min(page_size, total_rows - offset),
            )
        except Exception:
            break
        next_rows = payload.get("rows", [])
        if not next_rows:
            break
        rows.extend(next_rows)
        offset += len(next_rows)

    return rows


async def load_dataset_payload(dataset: str) -> dict[str, Any]:
    bundle = await fetch_dataset_bundle(dataset)
    return build_dashboard_payload(bundle, HF_BASE_URL)


async def load_record_index_payload(dataset: str) -> dict[str, Any]:
    metadata_bundle = await fetch_dataset_metadata(dataset)
    config, split = await fetch_dataset_viewer_split(metadata_bundle["dataset"])
    viewer_rows = await fetch_dataset_viewer_rows(metadata_bundle["dataset"], config, split, offset=0, length=5)

    feature_names, _feature_dtypes = extract_viewer_features(viewer_rows)
    record_key_field = detect_record_key_field(feature_names)

    if record_key_field == "episode_index":
        info = await fetch_dataset_info(metadata_bundle["encoded_dataset"])
        total_records = int(info.get("total_episodes", 0) or 0)
        records = [str(index) for index in range(total_records)]
    else:
        rows = viewer_rows.get("rows", [])
        records: list[str] = []
        for row in rows:
            row_payload = row.get("row", {})
            value = row_payload.get(record_key_field)
            if value is None:
                continue
            text_value = str(value)
            if text_value not in records:
                records.append(text_value)
        total_records = len(records)

    selector_payload = await load_record_selector_payload(
        dataset=metadata_bundle["dataset"],
        encoded_dataset=metadata_bundle["encoded_dataset"],
        siblings=metadata_bundle["metadata"].get("siblings", []),
        record_key_field=record_key_field,
    )
    if selector_payload:
        records = selector_payload["records"] or records

    return {
        "dataset": metadata_bundle["dataset"],
        "record_key_field": record_key_field,
        "records": records,
        "task_key_field": selector_payload["task_key_field"] if selector_payload else "task_index",
        "episode_key_field": selector_payload["episode_key_field"] if selector_payload else record_key_field,
        "task_options": selector_payload["task_options"] if selector_payload else [],
        "episode_options_by_task": selector_payload["episode_options_by_task"] if selector_payload else {},
        "default_task": selector_payload["default_task"] if selector_payload else "",
        "default_record": selector_payload["default_record"] if selector_payload else (records[0] if records else ""),
        "total_records": total_records,
        "config": config,
        "split": split,
    }


async def load_record_detail_payload(dataset: str, record_key: str) -> dict[str, Any]:
    metadata_bundle = await fetch_dataset_metadata(dataset)
    config, split = await fetch_dataset_viewer_split(metadata_bundle["dataset"])
    viewer_rows = await fetch_dataset_viewer_rows(metadata_bundle["dataset"], config, split, offset=0, length=5)
    feature_names, feature_dtypes = extract_viewer_features(viewer_rows)
    record_key_field = detect_record_key_field(feature_names)
    selector_payload = await load_record_selector_payload(
        dataset=metadata_bundle["dataset"],
        encoded_dataset=metadata_bundle["encoded_dataset"],
        siblings=metadata_bundle["metadata"].get("siblings", []),
        record_key_field=record_key_field,
    )

    try:
        filtered = await fetch_dataset_viewer_filtered_rows(
            dataset=metadata_bundle["dataset"],
            config=config,
            split=split,
            record_key_field=record_key_field,
            record_key=record_key,
            record_key_dtype=feature_dtypes.get(record_key_field),
            offset=0,
            length=8,
        )
    except Exception:
        filtered = {"rows": [], "num_rows_total": 0}

    rows = filtered.get("rows", [])
    first_row = rows[0].get("row", {}) if rows else {}
    record_context = build_record_context(record_key_field, record_key, first_row)

    preview_rows = []
    for row in rows:
        row_payload = row.get("row", {})
        preview_rows.append(
            {
                "frame_index": row_payload.get("frame_index"),
                "timestamp": row_payload.get("timestamp"),
                "task_index": row_payload.get("task_index"),
                "index": row_payload.get("index"),
                "done": row_payload.get("next.done"),
            }
        )

    info = await fetch_dataset_info(metadata_bundle["encoded_dataset"])
    chunks_size = int(info.get("chunks_size", 1000) or 1000)
    record_context = apply_single_task_fallback(record_context, info)
    episode_video_metadata = await load_episode_video_metadata(
        dataset=metadata_bundle["dataset"],
        encoded_dataset=metadata_bundle["encoded_dataset"],
        siblings=metadata_bundle["metadata"].get("siblings", []),
    )
    episode_stream_metadata = (
        episode_video_metadata.get(int(record_context["resolved_episode_index"]), {}).get("streams", {})
        if record_context["resolved_episode_index"] is not None
        else {}
    )
    all_filtered_rows = await fetch_complete_filtered_rows(
        dataset=metadata_bundle["dataset"],
        config=config,
        split=split,
        record_key_field=record_key_field,
        record_key=record_key,
        record_key_dtype=feature_dtypes.get(record_key_field),
        initial_payload=filtered,
    )
    all_row_payloads = [row.get("row", {}) for row in all_filtered_rows] or [row.get("row", {}) for row in rows]
    last_row = all_row_payloads[-1] if all_row_payloads else first_row
    action_feature = info.get("features", {}).get("action", {})
    state_feature = info.get("features", {}).get("observation.state", {})
    joint_trajectory = build_joint_trajectory_payload(
        all_row_payloads,
        action_names=action_feature.get("names", []) if isinstance(action_feature, dict) else [],
        state_names=state_feature.get("names", []) if isinstance(state_feature, dict) else [],
    )

    videos = build_record_video_matches(
        siblings=metadata_bundle["metadata"].get("siblings", []),
        encoded_dataset=metadata_bundle["encoded_dataset"],
        hf_base_url=HF_BASE_URL,
        chunks_size=chunks_size,
        resolved_episode_index=record_context["resolved_episode_index"],
        stream_clip_windows=episode_stream_metadata,
    )

    summary = {
        "record_key_field": record_key_field,
        "record_key": record_key,
        "frame_count": len(all_row_payloads),
        "start_frame": first_row.get("frame_index"),
        "end_frame": last_row.get("frame_index"),
        "start_timestamp": first_row.get("timestamp"),
        "end_timestamp": last_row.get("timestamp"),
        "task_field": record_context["task_field"],
        "task_value": record_context["task_value"],
        "task_description": extract_task_description_from_row(first_row)
        or (
            selector_payload.get("task_description_by_value", {}).get(str(record_context["task_id"]))
            if selector_payload and record_context.get("task_id") is not None
            else None
        )
        or (
            selector_payload.get("task_description_by_index", {}).get(str(record_context["task_index"]))
            if selector_payload and record_context.get("task_index") is not None
            else None
        ),
        "task_label": (
            selector_payload.get("task_name_by_index", {}).get(str(record_context["task_index"]))
            if selector_payload and record_context.get("task_index") is not None
            else None
        )
        or (
            str(first_row.get("task")).strip()
            if first_row.get("task") is not None and str(first_row.get("task")).strip()
            else None
        )
        or (
            str(record_context["task_id"])
            if record_context.get("task_id") is not None
            else None
        ),
        "episode_field": record_context["episode_field"],
        "episode_value": record_context["episode_value"],
        "task_index": record_context["task_index"],
        "task_id": record_context["task_id"],
        "episode_index": record_context["episode_index"],
        "episode_id": record_context["episode_id"],
        "resolved_episode_index": record_context["resolved_episode_index"],
        "action_dims": len(first_row.get("action", []) or []),
        "state_dims": len(first_row.get("observation.state", []) or []),
        "video_count": len(videos),
    }

    return {
        "dataset": metadata_bundle["dataset"],
        "record_key_field": record_key_field,
        "record_key": record_key,
        "config": config,
        "split": split,
        "total_rows": len(all_row_payloads),
        "summary": summary,
        "preview_rows": preview_rows,
        "joint_trajectory": joint_trajectory,
        "videos": videos,
    }


async def load_video_preview_payload(
    dataset: str,
    stream: str | None = None,
    offset: int = 0,
    limit: int = 18,
    record_key_field: str | None = None,
    record_key: str | None = None,
) -> dict[str, Any]:
    metadata_bundle = await fetch_dataset_metadata(dataset)
    siblings = metadata_bundle["metadata"].get("siblings", [])
    payload = build_video_preview_payload(
        dataset=metadata_bundle["dataset"],
        siblings=siblings,
        encoded_dataset=metadata_bundle["encoded_dataset"],
        hf_base_url=HF_BASE_URL,
        stream=stream,
        offset=offset,
        limit=limit,
    )

    if not record_key_field or not record_key:
        return payload

    config, split = await fetch_dataset_viewer_split(metadata_bundle["dataset"])
    viewer_rows = await fetch_dataset_viewer_rows(metadata_bundle["dataset"], config, split, offset=0, length=1)
    _feature_names, feature_dtypes = extract_viewer_features(viewer_rows)

    try:
        filtered = await fetch_dataset_viewer_filtered_rows(
            dataset=metadata_bundle["dataset"],
            config=config,
            split=split,
            record_key_field=record_key_field,
            record_key=record_key,
            record_key_dtype=feature_dtypes.get(record_key_field),
            offset=0,
            length=1,
        )
        first_row = filtered.get("rows", [{}])[0].get("row", {}) if filtered.get("rows") else {}
    except Exception:
        first_row = {}

    record_context = build_record_context(record_key_field, record_key, first_row)
    info = await fetch_dataset_info(metadata_bundle["encoded_dataset"])
    episode_video_metadata = await load_episode_video_metadata(
        dataset=metadata_bundle["dataset"],
        encoded_dataset=metadata_bundle["encoded_dataset"],
        siblings=siblings,
    )
    episode_stream_metadata = (
        episode_video_metadata.get(int(record_context["resolved_episode_index"]), {}).get("streams", {})
        if record_context["resolved_episode_index"] is not None
        else {}
    )
    filtered_videos = build_record_video_matches(
        siblings=siblings,
        encoded_dataset=metadata_bundle["encoded_dataset"],
        hf_base_url=HF_BASE_URL,
        chunks_size=int(info.get("chunks_size", 1000) or 1000),
        resolved_episode_index=record_context["resolved_episode_index"],
        stream_clip_windows=episode_stream_metadata,
    )

    if stream:
        filtered_videos = [video for video in filtered_videos if video["stream"] == stream]

    paged_videos = filtered_videos[offset : offset + limit]
    stream_counts: dict[str, int] = {}
    for video in filtered_videos:
        stream_name = video["stream"]
        stream_counts[stream_name] = stream_counts.get(stream_name, 0) + 1

    payload.update(
        {
            "selected_stream": stream or (paged_videos[0]["stream"] if paged_videos else ""),
            "streams": [
                {"name": name, "count": count}
                for name, count in sorted(stream_counts.items(), key=lambda item: (-item[1], item[0]))
            ],
            "videos": paged_videos,
            "total_videos": len(filtered_videos),
            "total_all_videos": len(filtered_videos),
            "has_more": offset + limit < len(filtered_videos),
        }
    )
    return payload
