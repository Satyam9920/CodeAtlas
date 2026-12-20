from ..common import currency


class BaseRule:
    def apply(self, amount: int) -> int:
        return amount


class DiscountRule(BaseRule):
    def compute_total(self, amount: int) -> str:
        reduced = max(0, amount - 50)
        return currency.format_inr(reduced)
