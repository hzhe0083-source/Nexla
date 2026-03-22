from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from .base import Operator, OperatorContext, OperatorResult, OperatorSpec


@dataclass
class NoOpOperator:
    spec: OperatorSpec = OperatorSpec(
        name="noop",
        description="Placeholder operator that does nothing.",
        tags=("example",),
        entry_point="noop",
    )

    def run(self, context: OperatorContext) -> OperatorResult:
        return OperatorResult(success=True, message="No-op executed.")


def build_operator_registry(operators: Iterable[Operator] | None = None) -> dict[str, Operator]:
    registry: dict[str, Operator] = {}
    # Seed registry with noop operator to ensure we have at least one entry.
    noop = NoOpOperator()
    registry[noop.spec.name] = noop
    for operator in operators or []:
        registry[operator.spec.name] = operator
    return registry


def list_operator_specs(registry: dict[str, Operator]) -> list[OperatorSpec]:
    return [operator.spec for operator in registry.values()]
