from __future__ import annotations

from typing import Any


def extract_joint_names(feature_names: Any) -> list[str]:
    if isinstance(feature_names, list):
        return [str(name) for name in feature_names if str(name).strip()]

    if isinstance(feature_names, dict):
        flattened_names: list[str] = []
        for value in feature_names.values():
            flattened_names.extend(extract_joint_names(value))
        return flattened_names

    return []


def sample_indices(total_points: int, max_points: int) -> list[int]:
    if total_points <= 0:
        return []
    if total_points <= max_points or max_points <= 1:
        return list(range(total_points))

    indices: list[int] = []
    for sample_index in range(max_points):
        point_index = round(sample_index * (total_points - 1) / (max_points - 1))
        if not indices or point_index != indices[-1]:
            indices.append(point_index)

    if indices[-1] != total_points - 1:
        indices.append(total_points - 1)
    return indices


def normalize_joint_names(feature_config: dict[str, Any] | None, fallback_size: int) -> list[str]:
    names = feature_config.get("names", []) if isinstance(feature_config, dict) else []
    normalized_names = extract_joint_names(names)

    if len(normalized_names) >= fallback_size:
        return normalized_names[:fallback_size]

    for index in range(len(normalized_names), fallback_size):
        normalized_names.append(f"joint_{index + 1}")
    return normalized_names


def build_joint_trajectory_payload(
    rows: list[dict[str, Any]],
    action_names: list[str],
    state_names: list[str],
    *,
    max_points: int = 180,
) -> dict[str, Any]:
    if not rows:
        return {
            "x_axis_key": "timestamp",
            "x_values": [],
            "time_values": [],
            "frame_values": [],
            "joint_trajectories": [],
            "sampled_points": 0,
            "total_points": 0,
        }

    first_action = rows[0].get("action") or []
    first_state = rows[0].get("observation.state") or []
    joint_count = max(len(first_action), len(first_state), len(action_names), len(state_names))
    if joint_count == 0:
        return {
            "x_axis_key": "timestamp",
            "x_values": [],
            "time_values": [],
            "frame_values": [],
            "joint_trajectories": [],
            "sampled_points": 0,
            "total_points": len(rows),
        }

    normalized_action_names = normalize_joint_names({"names": action_names}, joint_count)
    normalized_state_names = normalize_joint_names({"names": state_names}, joint_count)
    sample_points = sample_indices(len(rows), max_points)
    sampled_rows = [rows[index] for index in sample_points]
    time_values = [
        float(row.get("timestamp")) if row.get("timestamp") is not None else float(index)
        for index, row in enumerate(sampled_rows)
    ]
    frame_values = [
        int(row.get("frame_index")) if row.get("frame_index") is not None else index
        for index, row in enumerate(sampled_rows)
    ]

    trajectories: list[dict[str, Any]] = []
    for joint_index in range(joint_count):
        action_values: list[float | None] = []
        state_values: list[float | None] = []
        has_values = False

        for row in sampled_rows:
            action = row.get("action") or []
            state = row.get("observation.state") or []
            action_value = action[joint_index] if joint_index < len(action) else None
            state_value = state[joint_index] if joint_index < len(state) else None

            action_values.append(float(action_value) if action_value is not None else None)
            state_values.append(float(state_value) if state_value is not None else None)
            if action_value is not None or state_value is not None:
                has_values = True

        if not has_values:
            continue

        trajectories.append(
            {
                "joint_name": normalized_action_names[joint_index] or normalized_state_names[joint_index],
                "action_name": normalized_action_names[joint_index],
                "state_name": normalized_state_names[joint_index],
                "action_values": action_values,
                "state_values": state_values,
            }
        )

    return {
        "x_axis_key": "timestamp",
        "x_values": time_values,
        "time_values": time_values,
        "frame_values": frame_values,
        "joint_trajectories": trajectories,
        "sampled_points": len(sampled_rows),
        "total_points": len(rows),
    }
