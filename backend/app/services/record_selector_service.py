from __future__ import annotations

from collections import defaultdict
from typing import Any
from urllib.parse import quote

import pyarrow as pa
import pyarrow.parquet as pq

from ..core.config import HF_BASE_URL
from .hf_client import fetch_bytes

_RECORD_SELECTOR_CACHE: dict[str, dict[str, Any]] = {}
_EPISODE_VIDEO_METADATA_CACHE: dict[str, dict[int, dict[str, Any]]] = {}


def build_dataset_file_url(encoded_dataset: str, file_path: str) -> str:
    return f"{HF_BASE_URL}/datasets/{encoded_dataset}/resolve/main/{quote(file_path, safe='/')}"


def read_parquet_rows(raw_bytes: bytes, columns: list[str] | None = None) -> list[dict[str, Any]]:
    buffer = pa.BufferReader(raw_bytes)
    parquet_file = pq.ParquetFile(buffer)
    available_columns = parquet_file.schema_arrow.names
    selected_columns = columns or available_columns
    valid_columns = [column for column in selected_columns if column in available_columns]
    table = parquet_file.read(columns=valid_columns or None)
    return table.to_pylist()


def read_parquet_columns(raw_bytes: bytes) -> list[str]:
    buffer = pa.BufferReader(raw_bytes)
    parquet_file = pq.ParquetFile(buffer)
    return list(parquet_file.schema_arrow.names)


def pick_first_text(*values: Any) -> str | None:
    for value in values:
        if value is None:
            continue
        if isinstance(value, list):
            for item in value:
                text = pick_first_text(item)
                if text:
                    return text
            continue
        text = str(value).strip()
        if text:
            return text
    return None


def pick_task_description(row: dict[str, Any]) -> str | None:
    return pick_first_text(
        row.get("description"),
        row.get("task_description"),
        row.get("instruction"),
        row.get("task_instruction"),
        row.get("prompt"),
        row.get("goal"),
        row.get("details"),
    )


def normalize_task_rows(
    task_rows: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, str], dict[str, str], dict[str, str]]:
    task_options: list[dict[str, Any]] = []
    task_name_by_index: dict[str, str] = {}
    task_description_by_value: dict[str, str] = {}
    task_description_by_index: dict[str, str] = {}
    seen_values: set[str] = set()

    for row in task_rows:
        task_index = row.get("task_index")
        task_value = pick_first_text(
            row.get("task_id"),
            row.get("__index_level_0__"),
            row.get("task"),
            row.get("name"),
            task_index,
        )
        if not task_value or task_value in seen_values:
            continue

        seen_values.add(task_value)
        task_description = pick_task_description(row)
        task_option = {
            "value": task_value,
            "label": task_value,
            "count": 0,
        }
        if task_description and task_description != task_value:
            task_option["description"] = task_description
            task_description_by_value[str(task_value)] = task_description

        task_options.append(task_option)
        if task_index is not None:
            task_name_by_index[str(task_index)] = task_value
            if task_description:
                task_description_by_index[str(task_index)] = task_description

    return task_options, task_name_by_index, task_description_by_value, task_description_by_index


def build_episode_option(
    row: dict[str, Any],
    record_key_field: str,
    episode_key_field: str,
) -> dict[str, str] | None:
    record_key = pick_first_text(
        row.get(record_key_field),
        row.get("episode_index"),
        row.get("episode_id"),
    )
    if not record_key:
        return None

    episode_label = pick_first_text(
        row.get(episode_key_field),
        row.get("episode_id"),
        row.get("episode_index"),
        record_key,
    )
    if episode_key_field == "episode_index" and episode_label is not None:
        episode_label = f"Episode {episode_label}"
    return {
        "value": record_key,
        "label": episode_label or record_key,
    }


def collect_row_tasks(
    row: dict[str, Any],
    task_name_by_index: dict[str, str],
    default_single_task: str | None = None,
) -> list[str]:
    task_values: list[str] = []
    row_tasks = row.get("tasks")

    if isinstance(row_tasks, list):
        for task_name in row_tasks:
            text = pick_first_text(task_name)
            if text and text not in task_values:
                task_values.append(text)

    direct_task = pick_first_text(row.get("task_id"))
    if direct_task and direct_task not in task_values:
        task_values.append(direct_task)

    task_index = row.get("task_index")
    if task_index is not None:
        mapped_task = task_name_by_index.get(str(task_index))
        if mapped_task and mapped_task not in task_values:
            task_values.append(mapped_task)
        elif not mapped_task:
            fallback_task = str(task_index)
            if fallback_task not in task_values:
                task_values.append(fallback_task)

    if not task_values and default_single_task:
        task_values.append(default_single_task)

    if not task_values:
        task_values.append("Unknown Task")

    return task_values


async def load_record_selector_payload(
    dataset: str,
    encoded_dataset: str,
    siblings: list[dict[str, Any]],
    record_key_field: str,
) -> dict[str, Any] | None:
    cache_key = f"{dataset}:{record_key_field}"
    cached_payload = _RECORD_SELECTOR_CACHE.get(cache_key)
    if cached_payload is not None:
        return cached_payload

    tasks_path = next(
        (
            item.get("rfilename")
            for item in siblings
            if item.get("rfilename") == "meta/tasks.parquet"
        ),
        None,
    )
    episode_paths = sorted(
        item.get("rfilename", "")
        for item in siblings
        if item.get("rfilename", "").startswith("meta/episodes/")
        and item.get("rfilename", "").endswith(".parquet")
    )

    if not tasks_path and not episode_paths:
        return None

    task_rows: list[dict[str, Any]] = []
    if tasks_path:
        task_bytes = await fetch_bytes(build_dataset_file_url(encoded_dataset, tasks_path))
        task_rows = read_parquet_rows(task_bytes)

    (
        task_options,
        task_name_by_index,
        task_description_by_value,
        task_description_by_index,
    ) = normalize_task_rows(task_rows)
    task_key_field = "task_id" if task_options else "task_index"
    default_single_task = task_options[0]["value"] if len(task_options) == 1 else None

    episode_columns = [
        record_key_field,
        "episode_index",
        "episode_id",
        "tasks",
        "task_id",
        "task_index",
    ]
    episode_rows: list[dict[str, Any]] = []
    for episode_path in episode_paths:
        episode_bytes = await fetch_bytes(build_dataset_file_url(encoded_dataset, episode_path))
        episode_rows.extend(read_parquet_rows(episode_bytes, columns=episode_columns))

    if not episode_rows:
        return None

    has_episode_id = any(row.get("episode_id") is not None for row in episode_rows)
    episode_key_field = "episode_id" if has_episode_id else "episode_index"
    episode_options_by_task: dict[str, list[dict[str, str]]] = defaultdict(list)
    episode_counts: dict[str, int] = defaultdict(int)
    all_records: list[str] = []

    for row in episode_rows:
        episode_option = build_episode_option(row, record_key_field, episode_key_field)
        if not episode_option:
            continue

        record_value = episode_option["value"]
        all_records.append(record_value)
        for task_value in collect_row_tasks(row, task_name_by_index, default_single_task):
            existing_options = episode_options_by_task[task_value]
            if not any(option["value"] == record_value for option in existing_options):
                existing_options.append(episode_option)
                episode_counts[task_value] += 1

    if not task_options:
        task_options = []
    else:
        for option in task_options:
            option["count"] = episode_counts.get(option["value"], 0)

    known_task_values = {option["value"] for option in task_options}
    for task_value, options in episode_options_by_task.items():
        if task_value in known_task_values:
            continue
        task_options.append(
            {
                "value": task_value,
                "label": task_value,
                "count": episode_counts.get(task_value, len(options)),
            }
        )

    task_options = [option for option in task_options if option["count"] > 0]
    default_task = task_options[0]["value"] if task_options else ""
    default_record = (
        episode_options_by_task.get(default_task, [{}])[0].get("value", "")
        if default_task
        else ""
    )

    payload = {
        "task_key_field": task_key_field,
        "episode_key_field": episode_key_field,
        "task_options": task_options,
        "episode_options_by_task": dict(episode_options_by_task),
        "default_task": default_task,
        "default_record": default_record,
        "records": all_records,
        "task_name_by_index": task_name_by_index,
        "task_description_by_value": task_description_by_value,
        "task_description_by_index": task_description_by_index,
    }
    _RECORD_SELECTOR_CACHE[cache_key] = payload
    return payload


async def load_episode_video_metadata(
    dataset: str,
    encoded_dataset: str,
    siblings: list[dict[str, Any]],
) -> dict[int, dict[str, Any]]:
    cached_payload = _EPISODE_VIDEO_METADATA_CACHE.get(dataset)
    if cached_payload is not None:
        return cached_payload

    episode_paths = sorted(
        item.get("rfilename", "")
        for item in siblings
        if item.get("rfilename", "").startswith("meta/episodes/")
        and item.get("rfilename", "").endswith(".parquet")
    )
    if not episode_paths:
        return {}

    metadata_by_episode: dict[int, dict[str, Any]] = {}

    for episode_path in episode_paths:
        episode_bytes = await fetch_bytes(build_dataset_file_url(encoded_dataset, episode_path))
        columns = read_parquet_columns(episode_bytes)
        video_columns = [
            column
            for column in columns
            if column.startswith("videos/")
            and column.split("/")[-1] in {"chunk_index", "file_index", "from_timestamp", "to_timestamp"}
        ]
        rows = read_parquet_rows(episode_bytes, columns=["episode_index", *video_columns])

        for row in rows:
            episode_index = row.get("episode_index")
            if episode_index is None:
                continue

            streams: dict[str, dict[str, Any]] = {}
            for column in video_columns:
                _root, stream_name, field_name = column.split("/", 2)
                stream_entry = streams.setdefault(stream_name, {})
                stream_entry[field_name] = row.get(column)

            metadata_by_episode[int(episode_index)] = {
                "episode_index": int(episode_index),
                "streams": streams,
            }

    _EPISODE_VIDEO_METADATA_CACHE[dataset] = metadata_by_episode
    return metadata_by_episode
