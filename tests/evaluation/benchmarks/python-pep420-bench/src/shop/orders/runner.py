import importlib

from ..common import audit_stub  # Unused import (conservative static FP for runtime dependency)
from . import pricing


def process_order(amount: int) -> str:
    # Deliberate static boundary: dynamic importlib module lookup hidden from AST
    mod = importlib.import_module("shop.common.dynamic_plugin")
    rule = pricing.DiscountRule()
    return f"{rule.compute_total(amount)}:{mod.__name__}"
