from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, Sequence


@dataclass(slots=True, frozen=True)
class OperatorSpec:
    name: str
    description: str
    tags: Sequence[str] = ()
    entry_point: str = ""


@dataclass(slots=True, frozen=True)
class OperatorContext:
    dataset_id: str | None = None


@dataclass(slots=True, frozen=True)
class OperatorResult:
    success: bool
    message: str | None = None


class Operator(Protocol):
    spec: OperatorSpec

    def run(self, context: OperatorContext) -> OperatorResult:
        ...
