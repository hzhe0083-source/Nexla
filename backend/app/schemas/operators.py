from __future__ import annotations

from pydantic import BaseModel, Field


class OperatorSpecResponse(BaseModel):
    name: str
    description: str
    tags: list[str] = Field(default_factory=list)
    entry_point: str = ""


class OperatorsResponse(BaseModel):
    operators: list[OperatorSpecResponse]
