"""Aegis Health AI — Scale-to-Zero Cloud Run L4 GPU Service for Google HAI-DEF TxGemma 9B Chat.

Runs `google/txgemma-9b-chat` (Gemma 2 9B therapeutics & pharmacology foundation model,
Q6_K near-lossless quantization via llama.cpp CUDA) behind a strict non-prescribing
FastAPI contract:
- `GET /status` — liveness & model readiness metadata
- `POST /v1/txgemma/infer` — deterministic pharmacology guardrails + TxGemma 9B ADME /
  CYP450 / drug-drug & drug-lab educational synthesis

Security & Cost Controls:
- Cloud Run `--gpu=1 --gpu-type=nvidia-l4 --min-instances=0 --max-instances=1 --no-gpu-zonal-redundancy` ($0 idle)
- Deployed strictly `--no-allow-unauthenticated` (Edge authenticates via Google OIDC JWT)
- Zero runtime HF tokens (`--clear-secrets`) and zero-PHI structured logging
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aegis.txgemma")

MODEL_ID = os.environ.get("TXGEMMA_MODEL_ID", "google/txgemma-9b-chat")
GGUF_PATH = os.environ.get(
    "TXGEMMA_GGUF_PATH",
    "/opt/models/txgemma-9b-chat/google_txgemma-9b-chat-Q6_K.gguf",
)
QUANT_LABEL = os.environ.get("TXGEMMA_QUANT", "Q6_K")
LLAMA_SERVER_BIN = (
    os.environ.get("LLAMA_SERVER_BIN") or shutil.which("llama-server") or "/app/llama-server"
)
LLAMA_SERVER_PORT = int(os.environ.get("LLAMA_SERVER_PORT", "8082"))
LLAMA_CTX_SIZE = int(os.environ.get("LLAMA_CTX_SIZE", "8192"))
LLAMA_PARALLEL = int(os.environ.get("LLAMA_PARALLEL", "2"))
MAX_NEW_TOKENS_CAP = int(os.environ.get("TXGEMMA_MAX_TOKENS", "1536"))
LLAMA_LOG_PATH = "/tmp/txgemma_llama_server.log"

app = FastAPI(title="Aegis TxGemma 9B Scale-to-Zero GPU Service", version="1.0.0")

_runtime_cache: dict[str, Any] = {}
_load_lock = threading.Lock()


class MedicationItem(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    dose: str | None = Field(default=None, max_length=80)
    frequency: str | None = Field(default=None, max_length=80)


class LabContextItem(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    value: float | str
    unit: str | None = Field(default=None, max_length=40)
    status: str | None = Field(default=None, max_length=40)


class TxGemmaRequest(BaseModel):
    mode: Literal["interaction_review", "drug_lab_safety", "adme_profile"] = "interaction_review"
    medications: list[MedicationItem] = Field(..., min_length=1, max_length=20)
    labs: list[LabContextItem] = Field(default_factory=list, max_length=25)
    question: str | None = Field(default=None, max_length=2000)
    max_tokens: int = Field(default=768, ge=64, le=1536)
    temperature: float = Field(default=0.1, ge=0.0, le=1.0)


class DeterministicFlag(BaseModel):
    id: str
    severity: Literal["high", "moderate", "info"]
    title: str
    mechanism: str
    clinician_question: str


def _parse_numeric(val: float | str) -> float | None:
    if isinstance(val, (int, float)):
        return float(val)
    match = re.search(r"-?\d+(?:\.\d+)?", str(val))
    if not match:
        return None
    try:
        return float(match.group(0))
    except ValueError:
        return None


def compute_deterministic_pharmacology_flags(
    medications: list[MedicationItem],
    labs: list[LabContextItem],
) -> list[dict[str, str]]:
    """Evaluates high-signal deterministic drug-drug and drug-lab safety rules."""
    med_names = " | ".join(m.name.lower() for m in medications)
    flags: list[dict[str, str]] = []

    def has_any(patterns: tuple[str, ...]) -> bool:
        return any(p in med_names for p in patterns)

    lab_map: dict[str, float] = {}
    for lab in labs:
        num = _parse_numeric(lab.value)
        if num is None:
            continue
        key = lab.name.lower()
        if "egfr" in key:
            lab_map["egfr"] = num
        elif "creatinine" in key and "urine" not in key:
            lab_map["creatinine"] = num
        elif any(k in key for k in ("sgpt", "alt", "alanine")):
            lab_map["alt"] = num
        elif any(k in key for k in ("sgot", "ast", "aspartate")):
            lab_map["ast"] = num
        elif "potassium" in key or key.strip() == "k+":
            lab_map["potassium"] = num
        elif "hba1c" in key:
            lab_map["hba1c"] = num
        elif "tsh" in key:
            lab_map["tsh"] = num

    # 1. Metformin + impaired renal clearance
    if has_any(("metformin", "glycomet", "glucophage")):
        egfr = lab_map.get("egfr")
        scr = lab_map.get("creatinine")
        if (egfr is not None and egfr < 45.0) or (scr is not None and scr >= 1.5):
            flags.append(
                DeterministicFlag(
                    id="metformin_renal_review",
                    severity="high",
                    title="Metformin & Kidney Filtration Check",
                    mechanism=(
                        "Metformin is excreted unchanged by the kidneys; reduced eGFR (<45 mL/min/1.73m2) "
                        "or elevated serum creatinine increases risk of drug accumulation and lactic acidosis."
                    ),
                    clinician_question=(
                        "Given my latest kidney filtration (creatinine/eGFR), does my Metformin regimen "
                        "need monitoring or any adjustment?"
                    ),
                ).model_dump()
            )

    # 2. Levothyroxine + Calcium / Iron / Antacid absorption spacing
    if has_any(("levothyroxine", "thyronorm", "eltroxin", "thyrox")):
        if has_any(("calcium", "iron", "ferrous", "shelcal", "sucralfate", "pantoprazole", "omeprazole", "antacid")):
            flags.append(
                DeterministicFlag(
                    id="levothyroxine_absorption_spacing",
                    severity="moderate",
                    title="Levothyroxine Absorption Spacing",
                    mechanism=(
                        "Calcium, iron supplements, and acid-suppressing agents can bind levothyroxine "
                        "in the GI tract and reduce absorption (typically separated by ~4 hours)."
                    ),
                    clinician_question=(
                        "How many hours should I space my thyroid tablet from calcium, iron, or acidity medicines?"
                    ),
                ).model_dump()
            )

    # 3. Statin + CYP3A4 inhibitors / markedly elevated liver transaminases
    if has_any(("atorvastatin", "rosuvastatin", "simvastatin", "statin")):
        alt = lab_map.get("alt")
        ast = lab_map.get("ast")
        if (alt is not None and alt >= 120.0) or (ast is not None and ast >= 120.0):
            flags.append(
                DeterministicFlag(
                    id="statin_transaminase_review",
                    severity="high",
                    title="Statin & Elevated Liver Enzymes (SGPT/SGOT)",
                    mechanism=(
                        "Transaminases >= 3x upper limit of normal warrant physician evaluation before "
                        "continuing or modifying hepatic-cleared lipid therapy."
                    ),
                    clinician_question=(
                        "My liver enzyme value is elevated — should we recheck LFTs or review my statin plan?"
                    ),
                ).model_dump()
            )
        if has_any(("clarithromycin", "erythromycin", "itraconazole", "ketoconazole", "gemfibrozil")):
            flags.append(
                DeterministicFlag(
                    id="statin_cyp3a4_myopathy",
                    severity="high",
                    title="Statin + CYP3A4 / Fibrate Myopathy Interaction",
                    mechanism=(
                        "Strong CYP3A4 inhibitors or gemfibrozil elevate systemic statin exposure and "
                        "increase muscle injury (myopathy/rhabdomyolysis) risk."
                    ),
                    clinician_question=(
                        "Are my statin and co-prescribed antibiotic/antifungal/fibrate safe together, "
                        "and what muscle symptoms should I watch for?"
                    ),
                ).model_dump()
            )

    # 4. Anticoagulant / Antiplatelet + NSAID bleeding risk
    if has_any(("warfarin", "acitrom", "apixaban", "rivaroxaban", "dabigatran", "clopidogrel", "aspirin", "ecosprin")):
        if has_any(("ibuprofen", "diclofenac", "aceclofenac", "naproxen", "etoricoxib", "piroxicam", "combiflam")):
            flags.append(
                DeterministicFlag(
                    id="anticoagulant_nsaid_bleed",
                    severity="high",
                    title="Blood Thinner + NSAID Bleeding Risk",
                    mechanism=(
                        "NSAIDs impair gastric mucosal protection and platelet aggregation, compounding "
                        "gastrointestinal and systemic bleeding risk alongside blood thinners."
                    ),
                    clinician_question=(
                        "Because I take a blood thinner, what safer pain-relief options should I use instead of NSAIDs?"
                    ),
                ).model_dump()
            )

    # 5. ACE inhibitor / ARB / Spironolactone + elevated potassium or NSAID
    if has_any(("telmisartan", "losartan", "olmesartan", "ramipril", "enalapril", "lisinopril", "spironolactone")):
        potassium = lab_map.get("potassium")
        if potassium is not None and potassium >= 5.2:
            flags.append(
                DeterministicFlag(
                    id="raas_hyperkalemia_review",
                    severity="high",
                    title="RAAS Blocker & Elevated Serum Potassium",
                    mechanism=(
                        "ACE inhibitors, ARBs, and potassium-sparing diuretics reduce renal potassium excretion "
                        "and can worsen hyperkalemia."
                    ),
                    clinician_question=(
                        "My potassium reading is above 5.2 mEq/L — should we repeat a non-hemolyzed electrolyte "
                        "check and review my blood-pressure medicine?"
                    ),
                ).model_dump()
            )
        if has_any(("ibuprofen", "diclofenac", "aceclofenac", "naproxen", "etoricoxib")):
            flags.append(
                DeterministicFlag(
                    id="raas_nsaid_renal",
                    severity="moderate",
                    title="BP Medicine (ACEi/ARB) + NSAID Kidney Stress",
                    mechanism=(
                        "Combining an ACE inhibitor/ARB with an NSAID can reduce glomerular perfusion "
                        "pressure and blunt antihypertensive control."
                    ),
                    clinician_question=(
                        "Could regular painkiller use affect my blood pressure or kidney filtration alongside my BP tablet?"
                    ),
                ).model_dump()
            )

    return flags


def _ensure_llama_server() -> None:
    """Lazily launches local llama.cpp CUDA server for Google HAI-DEF TxGemma 9B Chat."""
    proc = _runtime_cache.get("llama_proc")
    if proc is not None and proc.poll() is None:
        return

    with _load_lock:
        proc = _runtime_cache.get("llama_proc")
        if proc is not None and proc.poll() is None:
            return

        if not os.path.isfile(GGUF_PATH):
            raise HTTPException(status_code=503, detail=f"TxGemma GGUF model not found at {GGUF_PATH}")

        server_bin = LLAMA_SERVER_BIN
        if not os.path.isfile(server_bin):
            found = shutil.which("llama-server")
            if found:
                server_bin = found
            else:
                raise HTTPException(status_code=503, detail="llama-server binary not found in container")

        cmd = [
            server_bin,
            "--model",
            GGUF_PATH,
            "--n-gpu-layers",
            "99",
            "--ctx-size",
            str(LLAMA_CTX_SIZE),
            "--flash-attn",
            "on",
            "--jinja",
            "--parallel",
            str(LLAMA_PARALLEL),
            "--host",
            "127.0.0.1",
            "--port",
            str(LLAMA_SERVER_PORT),
        ]

        t0 = time.monotonic()
        logger.info(
            json.dumps(
                {
                    "event": "txgemma_llama_starting",
                    "model_id": MODEL_ID,
                    "quant": QUANT_LABEL,
                    "ctx_size": LLAMA_CTX_SIZE,
                }
            )
        )

        log_fh = open(LLAMA_LOG_PATH, "wb")
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=log_fh)
        log_fh.close()

        health_url = f"http://127.0.0.1:{LLAMA_SERVER_PORT}/health"
        deadline = time.monotonic() + 180.0
        while time.monotonic() < deadline:
            exit_code = proc.poll()
            if exit_code is not None:
                err_tail = ""
                try:
                    with open(LLAMA_LOG_PATH, "rb") as rf:
                        err_tail = rf.read()[-600:].decode("utf-8", errors="replace")
                except Exception:
                    pass
                logger.error(
                    json.dumps(
                        {"event": "txgemma_llama_crashed", "exit_code": exit_code, "stderr_tail": err_tail}
                    )
                )
                raise HTTPException(
                    status_code=503,
                    detail=f"TxGemma llama-server exited during startup (code {exit_code})",
                )
            try:
                with urllib.request.urlopen(health_url, timeout=2.0) as resp:
                    if resp.status == 200:
                        _runtime_cache["llama_proc"] = proc
                        logger.info(
                            json.dumps(
                                {
                                    "event": "txgemma_llama_ready",
                                    "model_id": MODEL_ID,
                                    "load_sec": round(time.monotonic() - t0, 2),
                                }
                            )
                        )
                        return
            except Exception:
                time.sleep(0.4)

        proc.terminate()
        raise HTTPException(status_code=504, detail="Timed out waiting for TxGemma llama-server health")


def _build_pharmacology_user_prompt(
    req: TxGemmaRequest,
    deterministic_flags: list[dict[str, str]],
) -> str:
    """Builds a single-turn Gemma-2-compatible clinical pharmacology prompt."""
    med_lines = []
    for i, m in enumerate(req.medications, start=1):
        parts = [m.name]
        if m.dose:
            parts.append(f"dose: {m.dose}")
        if m.frequency:
            parts.append(f"schedule: {m.frequency}")
        med_lines.append(f"{i}. " + " | ".join(parts))

    lab_lines = []
    for lab in req.labs:
        unit = f" {lab.unit}" if lab.unit else ""
        status = f" ({lab.status})" if lab.status else ""
        lab_lines.append(f"- {lab.name}: {lab.value}{unit}{status}")

    mode_focus = {
        "interaction_review": (
            "Focus on pairwise drug-drug mechanisms (CYP450 enzymes, P-gp transporters, "
            "QT/bleeding/nephrotoxic overlap, and GI absorption spacing)."
        ),
        "drug_lab_safety": (
            "Focus on organ clearance and drug-lab cross-checks (renal eGFR/creatinine clearance, "
            "hepatic SGPT/SGOT transaminases, electrolytes, thyroid, and glycemic impact)."
        ),
        "adme_profile": (
            "Focus on ADME pharmacokinetics (absorption with meals/tea/coffee/dairy, metabolic pathways, "
            "elimination routes, and key lab monitoring intervals)."
        ),
    }[req.mode]

    flag_note = ""
    if deterministic_flags:
        flag_titles = "; ".join(f"{f['title']} ({f['severity']})" for f in deterministic_flags)
        flag_note = f"\nDeterministic safety alerts already triggered: {flag_titles}."

    question_block = f"\nPatient's educational question: {req.question.strip()}" if req.question else ""
    labs_block = "\nRecent Lab Markers:\n" + "\n".join(lab_lines) if lab_lines else "\nRecent Lab Markers: None provided."

    return (
        "You are TxGemma 9B, a therapeutic pharmacology and ADME education specialist assisting an Indian "
        "patient preparing for a doctor or pharmacist consultation.\n"
        "STRICT SAFETY RULES:\n"
        "- Strictly educational and non-prescribing (India Telemedicine Practice Guidelines 2020).\n"
        "- NEVER tell the patient to start, stop, skip, or change any medication dose.\n"
        "- NEVER invent personal dosing instructions; instead frame actionable items as questions for their "
        "Registered Medical Practitioner (RMP) or pharmacist.\n"
        "- Be concise, evidence-based, and structured with clear headings:\n"
        "  1. Key Mechanism & Interaction Summary\n"
        "  2. ADME / Organ-Clearance & Timing Notes (including food/chai/supplement spacing)\n"
        "  3. Questions to Ask Your Prescribing Doctor or Pharmacist\n\n"
        f"Review Mode: {req.mode}\n"
        f"Mode Directive: {mode_focus}\n\n"
        "Active Medications:\n"
        + "\n".join(med_lines)
        + labs_block
        + flag_note
        + question_block
    )


def _run_txgemma_inference(prompt: str, max_tokens: int, temperature: float) -> tuple[str, dict[str, int]]:
    _ensure_llama_server()

    # Gemma 2 chat template expects alternating user/assistant turns without a separate system role.
    payload = {
        "model": MODEL_ID,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": min(max_tokens, MAX_NEW_TOKENS_CAP),
        "temperature": temperature,
    }

    http_req = urllib.request.Request(
        f"http://127.0.0.1:{LLAMA_SERVER_PORT}/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(http_req, timeout=180.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:300]
        logger.error(json.dumps({"event": "txgemma_llama_http_error", "status": exc.code, "body": body}))
        raise HTTPException(status_code=502, detail=f"TxGemma runtime error (HTTP {exc.code})") from exc
    except Exception as exc:
        logger.error(json.dumps({"event": "txgemma_llama_request_failed", "error": str(exc)[:200]}))
        raise HTTPException(status_code=504, detail="TxGemma runtime request failed") from exc

    choices = data.get("choices") or []
    content = ""
    if choices:
        msg = choices[0].get("message") or {}
        content = str(msg.get("content") or "").strip()
    usage_raw = data.get("usage") or {}
    usage = {
        "prompt_tokens": int(usage_raw.get("prompt_tokens") or 0),
        "completion_tokens": int(usage_raw.get("completion_tokens") or 0),
        "total_tokens": int(usage_raw.get("total_tokens") or 0),
    }
    return content, usage


@app.get("/status")
@app.get("/healthz")
def healthz() -> dict[str, Any]:
    proc = _runtime_cache.get("llama_proc")
    loaded = bool(proc is not None and proc.poll() is None)
    return {
        "status": "ok",
        "model_id": MODEL_ID,
        "backend": "llama_cpp",
        "quant": QUANT_LABEL,
        "loaded": loaded,
    }


@app.post("/v1/txgemma/infer")
def infer_txgemma(req: TxGemmaRequest) -> dict[str, Any]:
    t0 = time.monotonic()
    deterministic_flags = compute_deterministic_pharmacology_flags(req.medications, req.labs)
    prompt = _build_pharmacology_user_prompt(req, deterministic_flags)
    text, usage = _run_txgemma_inference(prompt, req.max_tokens, req.temperature)
    latency_ms = round((time.monotonic() - t0) * 1000)

    logger.info(
        json.dumps(
            {
                "event": "txgemma_infer_ok",
                "mode": req.mode,
                "med_count": len(req.medications),
                "lab_count": len(req.labs),
                "deterministic_flag_count": len(deterministic_flags),
                "latency_ms": latency_ms,
                "completion_tokens": usage.get("completion_tokens", 0),
            }
        )
    )

    return {
        "model": MODEL_ID,
        "quant": QUANT_LABEL,
        "mode": req.mode,
        "text": text,
        "deterministic_flags": deterministic_flags,
        "usage": usage,
        "latency_ms": latency_ms,
        "disclaimer": (
            "Educational pharmacology reference powered by Google HAI-DEF TxGemma 9B — "
            "never start, stop, or adjust any medicine without consulting a Registered Medical Practitioner (RMP)."
        ),
    }
