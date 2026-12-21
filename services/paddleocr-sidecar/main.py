"""PaddleOCR sidecar — receipt text extraction for claims (CPU)."""
from __future__ import annotations

import io
import os
import tempfile
from typing import Any

import numpy as np
from fastapi import FastAPI, File, UploadFile, HTTPException
from paddleocr import PaddleOCR
from PIL import Image

app = FastAPI(title="AuditIQ PaddleOCR", version="1.0.0")
_ocr: PaddleOCR | None = None
_captcha_models: list[Any] = []
DIGITS = "0123456789"


def get_ocr() -> PaddleOCR:
    global _ocr
    if _ocr is None:
        # ponytail: English-only CPU model; add lang='en' + 'hi' if mixed receipts need it
        _ocr = PaddleOCR(use_angle_cls=True, lang="en", use_gpu=False, show_log=False)
    return _ocr


def lines_from_result(result: Any) -> list[str]:
    lines: list[str] = []
    if not result:
        return lines
    pages = result if isinstance(result, list) else [result]
    for page in pages:
        if not page:
            continue
        for item in page:
            if not item or len(item) < 2:
                continue
            text_part = item[1]
            if isinstance(text_part, (list, tuple)) and text_part:
                lines.append(str(text_part[0]))
            elif isinstance(text_part, str):
                lines.append(text_part)
    return lines


def digits_from_probs(probs: Any, charset: list[str]) -> str:
    """Greedy CTC decode restricted to blank + 0-9 (ddddocr 1.6 set_ranges returns empty text)."""
    p = np.asarray(probs).reshape(-1, len(charset))
    best = p[:, [0] + [charset.index(d) for d in DIGITS]].argmax(1)
    out, prev = [], 0
    for k in best:
        if k and k != prev:
            out.append(DIGITS[k - 1])
        prev = k
    return "".join(out)


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": True}


@app.post("/extract")
async def extract(file: UploadFile = File(...)) -> dict[str, str]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="filename required")
    suffix = os.path.splitext(file.filename)[1] or ".jpg"
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="empty file")

    path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(data)
            path = tmp.name
        result = get_ocr().ocr(path, cls=True)
        text = "\n".join(lines_from_result(result))
        return {"text": text}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        if path and os.path.exists(path):
            os.unlink(path)


@app.post("/captcha/gst")
async def gst_captcha(file: UploadFile = File(...)) -> dict[str, str]:
    """Guess for the GST login CAPTCHA (always 6 digits); empty when no model reads all 6."""
    data = await file.read()
    if not data or len(data) > 200_000:
        raise HTTPException(status_code=400, detail="captcha image required (max 200 KB)")
    if not _captcha_models:
        import ddddocr

        # ponytail: generic models answer ~35% of GST captchas, ~2/3 of answers right (40-sample eval);
        # train a GST-only model on the GST-accepted labels in server/storage/gst-captcha to improve
        _captcha_models.extend([ddddocr.DdddOcr(show_ad=False, beta=True), ddddocr.DdddOcr(show_ad=False)])
    try:
        rgb = np.asarray(Image.open(io.BytesIO(data)).convert("RGB")).copy()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="unreadable image") from exc
    rgb[(rgb[..., 0] > 140) & (rgb[..., 1] < 110) & (rgb[..., 2] < 110)] = 205  # red strike line
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, "PNG")
    for model in _captcha_models:
        for img in (data, buf.getvalue()):
            r = model.classification(img, probability=True)
            text = digits_from_probs(r["probabilities"], r["charset"])
            if len(text) == 6:
                return {"text": text}
    return {"text": ""}
