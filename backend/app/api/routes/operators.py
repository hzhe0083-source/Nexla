from __future__ import annotations

from fastapi import APIRouter, Request

from ...operators.registry import list_operator_specs
from ...schemas import OperatorSpecResponse, OperatorsResponse

router = APIRouter()


@router.get("/operators", response_model=OperatorsResponse)
async def list_operators(request: Request) -> OperatorsResponse:
    registry = getattr(request.app.state, "operator_registry", {})
    operators = [
        OperatorSpecResponse(
            name=spec.name,
            description=spec.description,
            tags=list(spec.tags),
            entry_point=spec.entry_point,
        )
        for spec in list_operator_specs(registry)
    ]
    return OperatorsResponse(operators=operators)
