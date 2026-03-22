from __future__ import annotations

import os

APP_TITLE = "Nexla"
HF_BASE_URL = os.getenv("HF_BASE_URL", "https://huggingface.co").strip().rstrip("/")
HF_DATASET_VIEWER_BASE_URL = os.getenv(
    "HF_DATASET_VIEWER_BASE_URL",
    "https://datasets-server.huggingface.co",
).strip().rstrip("/")
HF_TOKEN = os.getenv("HF_TOKEN", "").strip()
EXAMPLE_DATASETS = [
    "lerobot-data-collection/level12_rac_2_2026-02-07",
    "imstevenpmwork/thanos_picking_power_gem",
    "lerobot/aloha_static_cups_open",
]
