from __future__ import annotations

from pydantic import BaseModel


class SuggestResponse(BaseModel):
    suggestions: list[str]


class BootstrapResponse(BaseModel):
    defaultDataset: str
    exampleDatasets: list[str]


class VideoStreamResponse(BaseModel):
    name: str
    count: int


class VideoItemResponse(BaseModel):
    path: str
    url: str
    stream: str
    filename: str
    chunk: str
    from_timestamp: float | None = None
    to_timestamp: float | None = None


class VideoPreviewResponse(BaseModel):
    dataset: str
    selected_stream: str
    streams: list[VideoStreamResponse]
    videos: list[VideoItemResponse]
    offset: int
    limit: int
    total_videos: int
    total_all_videos: int
    has_more: bool


class RecordSelectorOptionResponse(BaseModel):
    value: str
    label: str
    description: str | None = None
    count: int | None = None


class RecordIndexResponse(BaseModel):
    dataset: str
    record_key_field: str
    task_key_field: str
    episode_key_field: str
    records: list[str]
    task_options: list[RecordSelectorOptionResponse]
    episode_options_by_task: dict[str, list[RecordSelectorOptionResponse]]
    default_task: str
    default_record: str
    total_records: int
    config: str
    split: str


class RecordDetailResponse(BaseModel):
    dataset: str
    record_key_field: str
    record_key: str
    config: str
    split: str
    total_rows: int
    summary: dict[str, object]
    preview_rows: list[dict[str, object]]
    joint_trajectory: dict[str, object]
    videos: list[dict[str, object]]
