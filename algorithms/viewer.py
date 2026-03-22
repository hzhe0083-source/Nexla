from __future__ import annotations

from typing import Any
from urllib.parse import quote

NUMERIC_DTYPES = {
    "int8",
    "int16",
    "int32",
    "int64",
    "uint8",
    "uint16",
    "uint32",
    "uint64",
    "float16",
    "float32",
    "float64",
    "double",
}
BOOLEAN_DTYPES = {"bool", "boolean"}


def extract_dataset_identity(dataset: str) -> tuple[str, str]:
    normalized_dataset = dataset.strip()
    return normalized_dataset, quote(normalized_dataset, safe="/")


def build_viewer_url(base_url: str, path: str, **params: str | int) -> str:
    encoded = "&".join(f"{key}={quote(str(value), safe='')}" for key, value in params.items())
    return f"{base_url}/{path}?{encoded}"


def extract_feature_dtype(feature_type: Any) -> str | None:
    if not isinstance(feature_type, dict):
        return None

    dtype = feature_type.get("dtype")
    if dtype:
        return str(dtype)

    nested_feature = feature_type.get("feature")
    if nested_feature:
        return extract_feature_dtype(nested_feature)

    return None


def extract_viewer_features(viewer_payload: dict[str, Any]) -> tuple[list[str], dict[str, str | None]]:
    feature_names: list[str] = []
    feature_dtypes: dict[str, str | None] = {}
    for feature in viewer_payload.get("features", []):
        name = feature.get("name")
        if not name:
            continue
        field_name = str(name)
        feature_names.append(field_name)
        feature_dtypes[field_name] = extract_feature_dtype(feature.get("type"))
    return feature_names, feature_dtypes


def detect_record_key_field(feature_names: list[str]) -> str:
    preferred_fields = [
        "episode_index",
        "episode_id",
        "sample_id",
        "name",
        "id",
        "index",
    ]

    for field_name in preferred_fields:
        if field_name in feature_names:
            return field_name

    int_like = [name for name in feature_names if name.endswith("_index")]
    if int_like:
        return int_like[0]

    if feature_names:
        return feature_names[0]

    raise ValueError("No candidate record key field found.")


def serialize_filter_value(record_key: str, record_key_dtype: str | None = None) -> str:
    normalized_dtype = (record_key_dtype or "").lower()
    if normalized_dtype in NUMERIC_DTYPES or normalized_dtype in BOOLEAN_DTYPES:
        return record_key

    if not normalized_dtype:
        try:
            int(record_key)
        except ValueError:
            try:
                float(record_key)
            except ValueError:
                escaped = record_key.replace("'", "''")
                return f"'{escaped}'"
            else:
                return record_key
        else:
            return record_key

    escaped = record_key.replace("'", "''")
    return f"'{escaped}'"


def coerce_int(value: Any) -> int | None:
    if value is None or value == "":
        return None

    try:
        return int(str(value))
    except (TypeError, ValueError):
        return None
