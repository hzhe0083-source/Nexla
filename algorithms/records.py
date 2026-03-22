from __future__ import annotations

from typing import Any

from .viewer import coerce_int


def build_record_context(
    record_key_field: str,
    record_key: str,
    first_row: dict[str, Any],
) -> dict[str, Any]:
    task_index = first_row.get("task_index")
    task_id = first_row.get("task_id")
    episode_index = first_row.get("episode_index")
    episode_id = first_row.get("episode_id")

    if episode_index is None and record_key_field == "episode_index":
        episode_index = coerce_int(record_key)
    if episode_id is None and record_key_field == "episode_id":
        episode_id = record_key

    resolved_episode_index = coerce_int(episode_index)
    if resolved_episode_index is None and record_key_field == "episode_index":
        resolved_episode_index = coerce_int(record_key)

    task_field = None
    task_value = None
    if task_id is not None:
        task_field = "task_id"
        task_value = task_id
    elif task_index is not None:
        task_field = "task_index"
        task_value = task_index

    if record_key_field in {"episode_id", "episode_index"} and record_key:
        episode_field = record_key_field
        episode_value = record_key
    elif episode_id is not None:
        episode_field = "episode_id"
        episode_value = episode_id
    elif episode_index is not None:
        episode_field = "episode_index"
        episode_value = episode_index
    else:
        episode_field = record_key_field or None
        episode_value = record_key or None

    return {
        "task_field": task_field,
        "task_value": task_value,
        "episode_field": episode_field,
        "episode_value": episode_value,
        "task_index": task_index,
        "task_id": task_id,
        "episode_index": episode_index,
        "episode_id": episode_id,
        "resolved_episode_index": resolved_episode_index,
    }


def apply_single_task_fallback(record_context: dict[str, Any], info: dict[str, Any]) -> dict[str, Any]:
    if record_context.get("task_value") is not None:
        return record_context

    if coerce_int(info.get("total_tasks")) != 1:
        return record_context

    patched_context = dict(record_context)
    patched_context["task_field"] = "task_index"
    patched_context["task_value"] = 0
    patched_context["task_index"] = 0
    return patched_context
