from __future__ import annotations

from fastapi import APIRouter

from .routes.datasets import router as dataset_router
from .routes.operators import router as operator_router
from .routes.system import router as system_router

api_router = APIRouter()
api_router.include_router(system_router, tags=["system"])
api_router.include_router(dataset_router, tags=["datasets"])
api_router.include_router(operator_router, tags=["operators"])
