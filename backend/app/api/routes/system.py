from __future__ import annotations

from fastapi import APIRouter

from ...core.config import EXAMPLE_DATASETS
from ...schemas import BootstrapResponse

router = APIRouter()


@router.get("/bootstrap", response_model=BootstrapResponse)
async def bootstrap_frontend() -> BootstrapResponse:
    return BootstrapResponse(
        defaultDataset=EXAMPLE_DATASETS[0],
        exampleDatasets=EXAMPLE_DATASETS,
    )
