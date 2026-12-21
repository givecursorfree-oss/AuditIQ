"""Self-check for GST captcha digit decoding: python test_captcha.py"""
import sys
import types

sys.modules.setdefault("paddleocr", types.SimpleNamespace(PaddleOCR=object))
from main import digits_from_probs  # noqa: E402

charset = ["", "X", *"0123456789"]


def row(best: str, second: str | None = None) -> list[float]:
    r = [0.0] * len(charset)
    r[charset.index(best)] = 0.9
    if second is not None:
        r[charset.index(second)] = 0.5
    return r


# repeats collapse, blank separates repeats, non-digit falls back to best digit
steps = [row("3"), row("3"), row(""), row("3"), row("X", "5"), row("")]
assert digits_from_probs([steps], charset) == "335", digits_from_probs([steps], charset)
print("ok")
