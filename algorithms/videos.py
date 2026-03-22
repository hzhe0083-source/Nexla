from __future__ import annotations

from collections import Counter
from typing import Any
from urllib.parse import quote


def extract_video_stream(path: str) -> str:
    parts = path.split("/")
    if len(parts) >= 2 and parts[0] == "videos":
        return parts[1]
    return "default"


def build_video_entry(
    path: str,
    encoded_dataset: str,
    hf_base_url: str,
    clip_window: dict[str, Any] | None = None,
) -> dict[str, Any]:
    parts = path.split("/")
    return {
        "path": path,
        "url": f"{hf_base_url}/datasets/{encoded_dataset}/resolve/main/{quote(path, safe='/')}",
        "stream": extract_video_stream(path),
        "filename": parts[-1] if parts else path,
        "chunk": parts[-2] if len(parts) >= 2 else "",
        "from_timestamp": clip_window.get("from_timestamp") if clip_window else None,
        "to_timestamp": clip_window.get("to_timestamp") if clip_window else None,
    }


def build_video_preview_payload(
    dataset: str,
    siblings: list[dict[str, Any]],
    encoded_dataset: str,
    hf_base_url: str,
    stream: str | None = None,
    offset: int = 0,
    limit: int = 18,
) -> dict[str, Any]:
    video_paths = sorted(
        item.get("rfilename", "")
        for item in siblings
        if item.get("rfilename", "").endswith(".mp4")
    )
    stream_counts = Counter(extract_video_stream(path) for path in video_paths)
    streams = [
        {"name": name, "count": count}
        for name, count in sorted(stream_counts.items(), key=lambda item: (-item[1], item[0]))
    ]

    selected_stream = (stream or "").strip() or (streams[0]["name"] if streams else "")
    filtered_paths = [
        path for path in video_paths if not selected_stream or extract_video_stream(path) == selected_stream
    ]
    paged_paths = filtered_paths[offset : offset + limit]

    return {
        "dataset": dataset,
        "selected_stream": selected_stream,
        "streams": streams,
        "videos": [build_video_entry(path, encoded_dataset, hf_base_url) for path in paged_paths],
        "offset": offset,
        "limit": limit,
        "total_videos": len(filtered_paths),
        "total_all_videos": len(video_paths),
        "has_more": offset + limit < len(filtered_paths),
    }


def build_record_video_matches(
    siblings: list[dict[str, Any]],
    encoded_dataset: str,
    hf_base_url: str,
    chunks_size: int,
    resolved_episode_index: int | None,
    stream_clip_windows: dict[str, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    if resolved_episode_index is None:
        return []

    chunk_span = max(chunks_size, 1)
    chunk_index = resolved_episode_index // chunk_span
    file_index = resolved_episode_index % chunk_span
    suffix = f"chunk-{chunk_index:03d}/file-{file_index:03d}.mp4"

    matches = []
    for item in siblings:
        path = item.get("rfilename", "")
        if not path.endswith(".mp4"):
            continue
        stream_name = extract_video_stream(path)
        clip_window = (stream_clip_windows or {}).get(stream_name)
        expected_file_index = clip_window.get("file_index") if clip_window else None
        if expected_file_index is not None:
            expected_suffix = f"file-{int(expected_file_index):03d}.mp4"
            if not path.endswith(expected_suffix):
                continue
        elif not path.endswith(suffix):
            continue
        matches.append(
            build_video_entry(
                path,
                encoded_dataset,
                hf_base_url,
                clip_window=clip_window,
            )
        )
    return matches
