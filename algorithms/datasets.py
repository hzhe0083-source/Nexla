from __future__ import annotations

from collections import Counter
from typing import Any
from urllib.parse import quote


def summarize_files(siblings: list[dict[str, Any]]) -> dict[str, Any]:
    filenames = [item.get("rfilename", "") for item in siblings if item.get("rfilename")]
    parquet_files = sum(1 for name in filenames if name.endswith(".parquet"))
    video_files = sum(1 for name in filenames if name.endswith(".mp4"))
    meta_files = sum(1 for name in filenames if name.startswith("meta/"))
    other_files = len(filenames) - parquet_files - video_files - meta_files
    return {
        "total_files": len(filenames),
        "parquet_files": parquet_files,
        "video_files": video_files,
        "meta_files": meta_files,
        "other_files": max(other_files, 0),
        "sample_files": filenames[:18],
    }


def build_feature_summary(features: dict[str, Any]) -> tuple[list[str], list[dict[str, Any]]]:
    feature_names = list(features.keys())
    counter = Counter()
    for config in features.values():
        counter[str(config.get("dtype", "unknown"))] += 1
    distribution = [{"name": name, "value": value} for name, value in counter.items()]
    return feature_names, distribution


def extract_readme_excerpt(readme: str) -> str:
    lines = [line.rstrip() for line in readme.splitlines()]
    excerpt_lines: list[str] = []
    for line in lines:
        if line.strip().startswith("## Citation"):
            break
        excerpt_lines.append(line)
        if len(excerpt_lines) >= 90:
            break
    return "\n".join(excerpt_lines).strip()


def build_dashboard_payload(bundle: dict[str, Any], hf_base_url: str) -> dict[str, Any]:
    metadata = bundle["metadata"]
    info = bundle["info"]
    readme_text = bundle["readme_text"]
    quicksearch = bundle["quicksearch"]
    encoded_dataset = bundle["encoded_dataset"]
    dataset = bundle["dataset"]
    siblings = metadata.get("siblings", [])
    files = summarize_files(siblings)

    feature_names, feature_type_distribution = build_feature_summary(info.get("features", {}))
    data_files_size_in_mb = int(info.get("data_files_size_in_mb", 0) or 0)
    video_files_size_in_mb = int(info.get("video_files_size_in_mb", 0) or 0)

    summary = {
        "author": metadata.get("author"),
        "robot_type": info.get("robot_type"),
        "codebase_version": info.get("codebase_version"),
        "total_episodes": info.get("total_episodes"),
        "total_frames": info.get("total_frames"),
        "fps": info.get("fps"),
        "downloads": metadata.get("downloads"),
        "likes": metadata.get("likes"),
        "last_modified": metadata.get("lastModified"),
        "created_at": metadata.get("createdAt"),
        "splits_text": ", ".join(
            f"{name}: {value}" for name, value in (info.get("splits") or {}).items()
        )
        or "-",
        "data_path": info.get("data_path", "-"),
        "video_path": info.get("video_path", "-"),
    }

    metric_bars = [
        {"name": "Episodes", "value": int(info.get("total_episodes", 0) or 0)},
        {"name": "Frames", "value": int(info.get("total_frames", 0) or 0)},
        {"name": "FPS", "value": int(info.get("fps", 0) or 0)},
        {"name": "Parquet Files", "value": files["parquet_files"]},
        {"name": "Video Files", "value": files["video_files"]},
    ]

    return {
        "dataset": metadata.get("id", dataset),
        "summary": summary,
        "files": files,
        "storage": {
            "data_files_size_in_mb": data_files_size_in_mb,
            "video_files_size_in_mb": video_files_size_in_mb,
        },
        "feature_names": feature_names,
        "feature_type_distribution": feature_type_distribution,
        "metric_bars": metric_bars,
        "links": {
            "dataset": f"{hf_base_url}/datasets/{encoded_dataset}",
            "space": f"{hf_base_url}/spaces/lerobot/visualize_dataset?dataset={quote(dataset, safe='')}",
            "info_json": bundle["info_url"],
            "readme": bundle["readme_url"],
        },
        "readme_excerpt": extract_readme_excerpt(readme_text),
        "suggestions": [item.get("id") for item in quicksearch.get("datasets", []) if item.get("id")][:8],
    }
