"""Aegis Health AI — Shared Scale-to-Zero Cloud Run L4 GPU Service for MedSigLIP-448 & HeAR.

Co-hosts two lightweight Google HAI-DEF medical foundation encoders on ONE scale-to-zero L4 container
(`--min-instances=0 --max-instances=1`, $0 idle):
1. `google/medsiglip-448` (`/v1/medsiglip/triage`):
   Zero-shot medical image similarity & scan triage across Chest X-ray, Dermatology, Ophthalmology,
   and longitudinal scan change scoring (cosine similarity between baseline and follow-up embeddings).
2. `google/hear` (`/v1/hear/screen`):
   Health Acoustic Representations — 10-second cough/breath acoustic embedding & non-diagnostic
   respiratory wellness screening, designed to pair with Aegis Air Quality & Pulmonologist Guide.

Security:
- Strictly `--no-allow-unauthenticated` (Edge Worker authenticates via Google OIDC JWT)
- Zero-PHI structured logging (never logs raw audio, images, or user identifiers)
"""

from __future__ import annotations

import base64
import io
import json
import logging
import os
import time
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aegis.med_encoders")

MEDSIGLIP_MODEL_ID = os.environ.get("MEDSIGLIP_MODEL_ID", "google/medsiglip-448")
HEAR_MODEL_ID = os.environ.get("HEAR_MODEL_ID", "google/hear")

DEFAULT_MODALITY_LABELS: dict[str, list[str]] = {
    "chest_xray": [
        "normal chest radiograph without acute cardiopulmonary abnormality",
        "pulmonary consolidation or pneumonia infiltrate",
        "pleural effusion or costophrenic angle blunting",
        "cardiomegaly or enlarged cardiac silhouette",
        "pneumothorax or lung collapse",
        "pulmonary nodule or mass requiring specialist radiology review",
    ],
    "dermatology": [
        "benign regular pigmented nevus or normal skin",
        "erythematous inflammatory dermatitis or eczema",
        "fungal superficial skin infection or tinea",
        "suspicious asymmetric pigmented lesion requiring dermatologist dermoscopy",
        "urticarial wheal or allergic skin reaction",
    ],
    "ecg_strip": [
        "normal sinus rhythm tracing",
        "irregular rhythm suggestive of atrial fibrillation requiring physician ECG review",
        "tachycardia or rapid heart rate tracing",
        "ST segment elevation or depression requiring urgent emergency medical evaluation",
    ],
    "general": [
        "unremarkable routine clinical scan",
        "abnormal finding requiring specialist review",
        "low image quality or artifact requiring repeat capture",
    ],
}

app = FastAPI(title="Aegis MedSigLIP-448 + HeAR Scale-to-Zero Service", version="1.0.0")
_runtime_cache: dict[str, Any] = {}


class MedSigLipTriageRequest(BaseModel):
    image_base64: str = Field(..., min_length=16, max_length=8_500_000)
    baseline_image_base64: str | None = Field(default=None, max_length=8_500_000)
    modality: Literal["chest_xray", "dermatology", "ecg_strip", "general"] = "chest_xray"
    candidate_labels: list[str] | None = Field(default=None, max_length=12)


class HearRespiratoryRequest(BaseModel):
    audio_base64: str = Field(..., min_length=16, max_length=6_000_000)
    mime_type: str = Field(default="audio/wav", max_length=64)
    aqi_index: int | None = Field(default=None, ge=0, le=500)


def _load_medsiglip() -> tuple[Any, Any]:
    if "siglip_model" in _runtime_cache:
        return _runtime_cache["siglip_processor"], _runtime_cache["siglip_model"]

    import torch
    from transformers import AutoModel, AutoProcessor

    hf_token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    processor = AutoProcessor.from_pretrained(MEDSIGLIP_MODEL_ID, token=hf_token)
    model = AutoModel.from_pretrained(
        MEDSIGLIP_MODEL_ID,
        token=hf_token,
        torch_dtype=torch.bfloat16 if torch.cuda.is_available() else torch.float32,
    )
    if torch.cuda.is_available():
        model = model.to("cuda")
    model.eval()
    _runtime_cache["siglip_processor"] = processor
    _runtime_cache["siglip_model"] = model
    return processor, model


def _decode_rgb_image(b64: str) -> Any:
    from PIL import Image

    try:
        raw = base64.b64decode(b64, validate=True)
        return Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload") from exc


def _load_hear_model() -> Any:
    if "hear_model" in _runtime_cache:
        return _runtime_cache["hear_model"]

    from huggingface_hub import snapshot_download
    import tensorflow as tf

    hf_token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
    local_dir = snapshot_download(repo_id=HEAR_MODEL_ID, token=hf_token)
    loaded = tf.saved_model.load(local_dir)
    _runtime_cache["hear_model"] = loaded
    return loaded


def _decode_audio_16khz_mono(b64: str) -> Any:
    import numpy as np
    import soundfile as sf

    try:
        raw = base64.b64decode(b64, validate=True)
        audio, sample_rate = sf.read(io.BytesIO(raw), dtype="float32", always_2d=False)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid WAV/FLAC/OGG audio payload for HeAR") from exc

    if audio.ndim > 1:
        audio = np.mean(audio, axis=1)

    target_sr = 16_000
    if sample_rate != target_sr and sample_rate > 0:
        duration = len(audio) / float(sample_rate)
        target_len = max(1, int(round(duration * target_sr)))
        x_old = np.linspace(0.0, 1.0, num=len(audio))
        x_new = np.linspace(0.0, 1.0, num=target_len)
        audio = np.interp(x_new, x_old, audio).astype(np.float32)

    # HeAR operates on 2-second 16 kHz clips (32,000 samples); pad or trim cleanly up to 10s
    clip_samples = 32_000
    max_samples = 160_000
    audio = audio[:max_samples]
    if len(audio) < clip_samples:
        audio = np.pad(audio, (0, clip_samples - len(audio)))
    return audio.astype(np.float32)


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    return {
        "status": "ok",
        "medsiglip_model_id": MEDSIGLIP_MODEL_ID,
        "hear_model_id": HEAR_MODEL_ID,
        "medsiglip_loaded": "siglip_model" in _runtime_cache,
        "hear_loaded": "hear_model" in _runtime_cache,
    }


@app.post("/v1/medsiglip/triage")
def medsiglip_triage(req: MedSigLipTriageRequest) -> dict[str, Any]:
    import torch

    t0 = time.monotonic()
    processor, model = _load_medsiglip()
    labels = [lbl.strip()[:160] for lbl in (req.candidate_labels or DEFAULT_MODALITY_LABELS[req.modality]) if lbl.strip()]
    if not labels:
        raise HTTPException(status_code=400, detail="At least one candidate label is required")

    image = _decode_rgb_image(req.image_base64)
    inputs = processor(text=labels, images=image, padding="max_length", return_tensors="pt")
    if torch.cuda.is_available():
        inputs = {k: v.to("cuda") if hasattr(v, "to") else v for k, v in inputs.items()}

    with torch.inference_mode():
        outputs = model(**inputs)
        probs = torch.sigmoid(outputs.logits_per_image[0]).detach().float().cpu().tolist()
        current_embed = outputs.image_embeds[0]
        current_embed = current_embed / current_embed.norm(p=2, dim=-1, keepdim=True)

        longitudinal_similarity: float | None = None
        if req.baseline_image_base64:
            base_img = _decode_rgb_image(req.baseline_image_base64)
            base_inputs = processor(images=base_img, return_tensors="pt")
            if torch.cuda.is_available():
                base_inputs = {k: v.to("cuda") if hasattr(v, "to") else v for k, v in base_inputs.items()}
            base_embed = model.get_image_features(**base_inputs)[0]
            base_embed = base_embed / base_embed.norm(p=2, dim=-1, keepdim=True)
            longitudinal_similarity = round(float(torch.dot(current_embed, base_embed).item()), 4)

    ranked = sorted(
        [{"label": label, "score": round(float(score), 4)} for label, score in zip(labels, probs)],
        key=lambda item: item["score"],
        reverse=True,
    )
    latency_ms = int((time.monotonic() - t0) * 1000)
    logger.info(
        json.dumps(
            {
                "event": "aegis_medsiglip_triage",
                "modality": req.modality,
                "label_count": len(ranked),
                "has_baseline": bool(req.baseline_image_base64),
                "latency_ms": latency_ms,
            }
        )
    )
    return {
        "model": MEDSIGLIP_MODEL_ID,
        "modality": req.modality,
        "findings": ranked,
        "longitudinal_similarity": longitudinal_similarity,
        "latency_ms": latency_ms,
        "disclaimer": "Zero-shot visual triage indicator only — NOT a radiology or dermatology diagnosis. Review with a licensed specialist.",
    }


@app.post("/v1/hear/screen")
def hear_screen(req: HearRespiratoryRequest) -> dict[str, Any]:
    import numpy as np

    t0 = time.monotonic()
    audio = _decode_audio_16khz_mono(req.audio_base64)
    hear_model = _load_hear_model()
    infer_fn = hear_model.signatures["serving_default"]

    # Split up to 5 non-overlapping 2-second windows (32,000 samples each)
    clip_len = 32_000
    windows = [audio[i : i + clip_len] for i in range(0, len(audio) - clip_len + 1, clip_len)][:5]
    batch = np.stack(windows, axis=0)
    out = infer_fn(x=batch)
    embeddings = next(iter(out.values())).numpy()
    mean_embed = np.mean(embeddings, axis=0)
    embed_norm = float(np.linalg.norm(mean_embed))
    rms_energy = float(np.sqrt(np.mean(np.square(audio))))

    signal_quality = "good" if rms_energy >= 0.01 else "low_volume"
    aqi_advisory = (
        "Elevated ambient AQI detected — minimize outdoor exertion and consider N95 protection if symptomatic."
        if req.aqi_index is not None and req.aqi_index >= 150
        else None
    )

    latency_ms = int((time.monotonic() - t0) * 1000)
    logger.info(
        json.dumps(
            {
                "event": "aegis_hear_screen",
                "windows": len(windows),
                "signal_quality": signal_quality,
                "latency_ms": latency_ms,
            }
        )
    )
    return {
        "model": HEAR_MODEL_ID,
        "windows_analyzed": len(windows),
        "embedding_dim": int(mean_embed.shape[-1]),
        "embedding_l2_norm": round(embed_norm, 4),
        "signal_quality": signal_quality,
        "aqi_advisory": aqi_advisory,
        "latency_ms": latency_ms,
        "disclaimer": "Respiratory acoustic wellness indicator only — NOT a medical diagnosis. Consult a pulmonologist or call 112/108 for breathing distress.",
    }
