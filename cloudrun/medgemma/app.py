"""Aegis Health AI — Scale-to-Zero Cloud Run L4 GPU Service for Google HAI-DEF MedGemma 2.

Supports:
- `google/medgemma-2-26b-a4b-it` (INT4 quantized ~15 GB VRAM) for deep clinical SBAR/lab audits
- `google/medgemma-2-e4b-it` (~9 GB VRAM) for multimodal medical imaging (CXR, ECG, derm, US)

Security & Cost Controls:
- Designed for Cloud Run `--gpu=1 --gpu-type=nvidia-l4 --min-instances=0 --max-instances=1` ($0 idle)
- Deployed strictly with `--no-allow-unauthenticated` (Cloudflare Edge authenticates via Google OIDC JWT)
- Zero-PHI structured logging (never logs patient text, images, or transcripts)
- Deterministic Python clinical calculators attached to audit responses (zero arithmetic hallucination)
"""

from __future__ import annotations

import base64
import io
import json
import logging
import math
import os
import time
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aegis.medgemma")

MODEL_ID = os.environ.get("MEDGEMMA_MODEL_ID", "google/medgemma-2-e4b-it")
MAX_NEW_TOKENS_CAP = int(os.environ.get("MEDGEMMA_MAX_TOKENS", "1024"))
LOAD_IN_4BIT = os.environ.get("MEDGEMMA_LOAD_IN_4BIT", "true").lower() == "true"

app = FastAPI(title="Aegis MedGemma 2 Scale-to-Zero GPU Service", version="1.0.0")

_pipeline_cache: dict[str, Any] = {}


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(..., min_length=1, max_length=16_000)


class MedGemmaRequest(BaseModel):
    mode: Literal["clinical_audit", "imaging_triage", "chat"] = "clinical_audit"
    messages: list[ChatMessage] = Field(..., min_length=1, max_length=16)
    image_base64: str | None = Field(default=None, max_length=8_500_000)
    image_mime_type: str | None = Field(default=None, max_length=64)
    max_tokens: int = Field(default=768, ge=32, le=2048)
    temperature: float = Field(default=0.1, ge=0.0, le=1.0)
    calculator_inputs: dict[str, Any] | None = None


def compute_deterministic_calculators(inputs: dict[str, Any] | None) -> dict[str, Any]:
    """Runs deterministic clinical calculators to eliminate LLM arithmetic errors."""
    if not inputs:
        return {}
    results: dict[str, Any] = {}

    if all(k in inputs for k in ("serum_creatinine_mg_dl", "age_years", "sex")):
        scr = float(inputs["serum_creatinine_mg_dl"])
        age = float(inputs["age_years"])
        sex = str(inputs["sex"]).lower()
        if scr > 0 and 18 <= age <= 120 and sex in ("male", "female"):
            kappa = 0.7 if sex == "female" else 0.9
            alpha = -0.241 if sex == "female" else -0.302
            sex_factor = 1.012 if sex == "female" else 1.0
            ratio = scr / kappa
            egfr = round(142.0 * (min(ratio, 1.0) ** alpha) * (max(ratio, 1.0) ** -1.2) * (0.9938**age) * sex_factor, 1)
            results["egfr_ckd_epi_2021"] = {"value": egfr, "unit": "mL/min/1.73m2"}

    if all(k in inputs for k in ("age_years", "ast_u_l", "alt_u_l", "platelets_10e9_l")):
        age = float(inputs["age_years"])
        ast = float(inputs["ast_u_l"])
        alt = float(inputs["alt_u_l"])
        plt = float(inputs["platelets_10e9_l"])
        if age > 0 and ast > 0 and alt > 0 and plt > 0:
            fib4 = round((age * ast) / (plt * math.sqrt(alt)), 2)
            results["fib4"] = {"value": fib4, "unit": "index"}

    if all(k in inputs for k in ("fasting_glucose_mg_dl", "fasting_insulin_uiu_ml")):
        glu = float(inputs["fasting_glucose_mg_dl"])
        ins = float(inputs["fasting_insulin_uiu_ml"])
        if glu > 0 and ins > 0:
            results["homa_ir"] = {"value": round((glu * ins) / 405.0, 2), "unit": "index"}

    return results


def _load_medgemma_runtime() -> tuple[Any, Any]:
    """Lazily loads MedGemma 2 weights onto NVIDIA L4 GPU on first cold request."""
    if "model" in _pipeline_cache and "processor" in _pipeline_cache:
        return _pipeline_cache["processor"], _pipeline_cache["model"]

    import torch
    from transformers import AutoModelForImageTextToText, AutoProcessor, BitsAndBytesConfig

    hf_token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    quant_config = (
        BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_compute_dtype=torch.bfloat16,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_use_double_quant=True,
        )
        if LOAD_IN_4BIT and torch.cuda.is_available()
        else None
    )

    t0 = time.monotonic()
    processor = AutoProcessor.from_pretrained(MODEL_ID, token=hf_token)
    model = AutoModelForImageTextToText.from_pretrained(
        MODEL_ID,
        token=hf_token,
        device_map="auto" if torch.cuda.is_available() else None,
        torch_dtype=torch.bfloat16 if torch.cuda.is_available() else torch.float32,
        quantization_config=quant_config,
    )
    model.eval()
    _pipeline_cache["processor"] = processor
    _pipeline_cache["model"] = model
    logger.info(
        json.dumps(
            {
                "event": "medgemma_loaded",
                "model_id": MODEL_ID,
                "quant_4bit": bool(quant_config),
                "load_sec": round(time.monotonic() - t0, 2),
            }
        )
    )
    return processor, model


def _run_inference(req: MedGemmaRequest) -> tuple[str, dict[str, int]]:
    import torch
    from PIL import Image

    processor, model = _load_medgemma_runtime()
    pil_image = None
    if req.image_base64:
        try:
            raw_bytes = base64.b64decode(req.image_base64, validate=True)
            pil_image = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid base64 medical image payload") from exc

    formatted_messages: list[dict[str, Any]] = []
    for idx, msg in enumerate(req.messages):
        is_last_user = msg.role == "user" and idx == len(req.messages) - 1
        if is_last_user and pil_image is not None:
            formatted_messages.append(
                {
                    "role": "user",
                    "content": [
                        {"type": "image", "image": pil_image},
                        {"type": "text", "text": msg.content},
                    ],
                }
            )
        else:
            formatted_messages.append({"role": msg.role, "content": [{"type": "text", "text": msg.content}]})

    inputs = processor.apply_chat_template(
        formatted_messages,
        add_generation_prompt=True,
        tokenize=True,
        return_dict=True,
        return_tensors="pt",
    )
    if torch.cuda.is_available():
        inputs = {k: v.to(model.device) if hasattr(v, "to") else v for k, v in inputs.items()}

    prompt_len = int(inputs["input_ids"].shape[-1])
    max_new = min(req.max_tokens, MAX_NEW_TOKENS_CAP)
    do_sample = req.temperature > 0.01

    with torch.inference_mode():
        output_ids = model.generate(
            **inputs,
            max_new_tokens=max_new,
            do_sample=do_sample,
            temperature=req.temperature if do_sample else None,
        )

    generated_ids = output_ids[0][prompt_len:]
    output_text = processor.decode(generated_ids, skip_special_tokens=True).strip()
    usage = {
        "prompt_tokens": prompt_len,
        "completion_tokens": int(generated_ids.shape[-1]),
        "total_tokens": prompt_len + int(generated_ids.shape[-1]),
    }
    return output_text, usage


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    return {
        "status": "ok",
        "model_id": MODEL_ID,
        "loaded": "model" in _pipeline_cache,
        "quant_4bit": LOAD_IN_4BIT,
    }


@app.post("/v1/medgemma/infer")
def infer_medgemma(req: MedGemmaRequest) -> dict[str, Any]:
    t0 = time.monotonic()
    calc_results = compute_deterministic_calculators(req.calculator_inputs)
    text, usage = _run_inference(req)
    latency_ms = int((time.monotonic() - t0) * 1000)

    logger.info(
        json.dumps(
            {
                "event": "aegis_medgemma_infer",
                "mode": req.mode,
                "model_id": MODEL_ID,
                "has_image": bool(req.image_base64),
                "latency_ms": latency_ms,
                **usage,
            }
        )
    )
    return {
        "model": MODEL_ID,
        "mode": req.mode,
        "text": text,
        "deterministic_calculators": calc_results,
        "usage": usage,
        "latency_ms": latency_ms,
        "disclaimer": "AI clinical decision support synthesis only — verify with a registered medical practitioner.",
    }
