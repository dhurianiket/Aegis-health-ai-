"""Aegis Health AI — Scale-to-Zero Cloud Run L4 GPU Service for Google HAI-DEF MedGemma 2.

Official Transformers >= 5.15.0 Gemma 4 multimodal runtime:
- `google/medgemma-2-E4B-it` (~9-10 GB native BF16 on NVIDIA L4 24 GB — zero quantization loss,
  multimodal Chest X-ray / ECG / dermatology / ultrasound + clinical reasoning)
- `google/medgemma-2-26B-A4B-it` (optional INT4 ~15 GB on NVIDIA L4 for deep clinical reasoning)

Security & Cost Controls:
- Cloud Run `--gpu=1 --gpu-type=nvidia-l4 --min-instances=0 --max-instances=1 --no-gpu-zonal-redundancy` ($0 idle)
- Deployed strictly `--no-allow-unauthenticated` (Edge authenticates via Google OIDC JWT)
- Zero-PHI structured logging + deterministic Python clinical calculators
"""

from __future__ import annotations

import base64
import concurrent.futures
import io
import json
import logging
import math
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("aegis.medgemma")

BACKEND = os.environ.get("MEDGEMMA_BACKEND", "transformers").strip().lower()
MODEL_ID = os.environ.get("MEDGEMMA_MODEL_ID", "google/medgemma-2-E4B-it")
WEIGHTS_BUCKET = os.environ.get("WEIGHTS_BUCKET", "aegis-haidef-weights-sg")
MAX_NEW_TOKENS_CAP = int(os.environ.get("MEDGEMMA_MAX_TOKENS", "1024"))
LOAD_IN_4BIT = os.environ.get("MEDGEMMA_LOAD_IN_4BIT", "false").lower() == "true"
GGUF_PATH = os.environ.get(
    "MEDGEMMA_GGUF_PATH",
    "/opt/models/medgemma-2-26B-A4B-it/medgemma-2-26B-A4B-it-UD-Q4_K_XL.gguf",
)
MMPROJ_PATH = os.environ.get(
    "MEDGEMMA_MMPROJ_PATH",
    "/opt/models/medgemma-2-26B-A4B-it/mmproj-BF16.gguf",
)
LLAMA_SERVER_BIN = (
    os.environ.get("LLAMA_SERVER_BIN") or shutil.which("llama-server") or "/app/llama-server"
)
LLAMA_SERVER_PORT = int(os.environ.get("LLAMA_SERVER_PORT", "8081"))
LLAMA_CTX_SIZE = int(os.environ.get("LLAMA_CTX_SIZE", "8192"))
LLAMA_PARALLEL = int(os.environ.get("LLAMA_PARALLEL", "2"))

app = FastAPI(title="Aegis MedGemma 2 Scale-to-Zero GPU Service", version="2.0.0")

_pipeline_cache: dict[str, Any] = {}
_load_lock = threading.Lock()


def _get_metadata_access_token() -> str | None:
    """Fetches a short-lived GCP OAuth token from the Cloud Run Metadata Server."""
    req = urllib.request.Request(
        "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
        headers={"Metadata-Flavor": "Google"},
    )
    try:
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            return str(json.loads(resp.read().decode("utf-8")).get("access_token") or "") or None
    except Exception:
        return None


def _parallel_download_gcs_file(
    bucket: str,
    object_name: str,
    dst_path: str,
    total_size: int,
    token: str,
    workers: int = 16,
    chunk_bytes: int = 64 * 1024 * 1024,
) -> None:
    """Downloads a large GCS object into local tmpfs using parallel HTTP Range streams."""
    import urllib3

    encoded = urllib.parse.quote(object_name, safe="")
    url = f"https://storage.googleapis.com/storage/v1/b/{bucket}/o/{encoded}?alt=media"
    pool = urllib3.PoolManager(maxsize=workers + 4, retries=urllib3.Retry(total=3, backoff_factor=0.3))
    fd = os.open(dst_path, os.O_CREAT | os.O_RDWR | os.O_TRUNC, 0o644)
    try:
        os.ftruncate(fd, total_size)
        ranges = [
            (start, min(start + chunk_bytes - 1, total_size - 1))
            for start in range(0, total_size, chunk_bytes)
        ]

        def fetch_range(bounds: tuple[int, int]) -> None:
            start, end = bounds
            resp = pool.request(
                "GET",
                url,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Range": f"bytes={start}-{end}",
                },
                preload_content=False,
                timeout=urllib3.Timeout(connect=10.0, read=60.0),
            )
            try:
                if resp.status not in (200, 206):
                    raise RuntimeError(f"GCS range HTTP {resp.status} for {object_name}")
                pos = start
                for piece in resp.stream(4 * 1024 * 1024):
                    if not piece:
                        continue
                    written = 0
                    mv = memoryview(piece)
                    while written < len(piece):
                        n = os.pwrite(fd, mv[written:], pos + written)
                        written += n
                    pos += len(piece)
            finally:
                resp.release_conn()

        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
            list(ex.map(fetch_range, ranges))
    finally:
        os.close(fd)
        pool.clear()


def _stage_gcs_dir_parallel(src_dir: str, dst_dir: str) -> tuple[str, bool]:
    """Stages a /models/<prefix> GCS FUSE directory into /tmp using 16-stream parallel GCS ranges."""
    shutil.rmtree(dst_dir, ignore_errors=True)
    os.makedirs(dst_dir, exist_ok=True)
    prefix = src_dir.removeprefix("/models/").strip("/")
    token = _get_metadata_access_token()
    used_parallel = False

    for entry in os.listdir(src_dir):
        src = os.path.join(src_dir, entry)
        dst = os.path.join(dst_dir, entry)
        if not os.path.isfile(src):
            continue
        size = os.path.getsize(src)
        if token and size >= 32 * 1024 * 1024:
            try:
                _parallel_download_gcs_file(
                    bucket=WEIGHTS_BUCKET,
                    object_name=f"{prefix}/{entry}",
                    dst_path=dst,
                    total_size=size,
                    token=token,
                )
                used_parallel = True
                continue
            except Exception as exc:
                logger.warning(json.dumps({"event": "parallel_gcs_fallback", "error": str(exc)[:180]}))
        with open(src, "rb") as rf, open(dst, "wb") as wf:
            shutil.copyfileobj(rf, wf, length=16 * 1024 * 1024)
    return dst_dir, used_parallel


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
    enable_thinking: bool = Field(default=False)
    calculator_inputs: dict[str, Any] | None = None


def compute_deterministic_calculators(inputs: dict[str, Any] | None) -> dict[str, Any]:
    """Runs deterministic clinical calculators to eliminate LLM arithmetic errors."""
    if not inputs:
        return {}
    results: dict[str, Any] = {}

    scr_val = inputs.get("serum_creatinine_mg_dl", inputs.get("creatinine_mg_dl"))
    if scr_val is not None and all(k in inputs for k in ("age_years", "sex")):
        scr = float(scr_val)
        age = float(inputs["age_years"])
        sex = str(inputs["sex"]).lower()
        if scr > 0 and 18 <= age <= 120 and sex in ("male", "female"):
            kappa = 0.7 if sex == "female" else 0.9
            alpha = -0.241 if sex == "female" else -0.302
            sex_factor = 1.012 if sex == "female" else 1.0
            ratio = scr / kappa
            egfr = round(
                142.0
                * (min(ratio, 1.0) ** alpha)
                * (max(ratio, 1.0) ** -1.2)
                * (0.9938**age)
                * sex_factor,
                1,
            )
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

    with _load_lock:
        if "model" in _pipeline_cache and "processor" in _pipeline_cache:
            return _pipeline_cache["processor"], _pipeline_cache["model"]

        import torch
        import transformers
        from transformers import AutoProcessor

        model_cls = getattr(
            transformers,
            "AutoModelForMultimodalLM",
            getattr(transformers, "AutoModelForImageTextToText"),
        )

        hf_token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN")
        t0 = time.monotonic()

        # Fast parallel GCS staging into local tmpfs avoids both FUSE random mmap latency
        # and single-stream FUSE throughput caps, then frees /tmp immediately after GPU load.
        load_source = MODEL_ID
        staged_dir: str | None = None
        if os.path.isdir(MODEL_ID) and MODEL_ID.startswith("/models/"):
            t_copy = time.monotonic()
            staged_dir, used_parallel = _stage_gcs_dir_parallel(MODEL_ID, "/tmp/aegis_medgemma_stage")
            logger.info(
                json.dumps(
                    {
                        "event": "medgemma_staged_local",
                        "parallel_gcs": used_parallel,
                        "stage_sec": round(time.monotonic() - t_copy, 2),
                    }
                )
            )
            load_source = staged_dir

        is_local = os.path.isdir(load_source)
        if is_local:
            # Prevent transformers>=5.15 from querying Hugging Face Hub for optional remote CUDA kernels
            os.environ["HF_HUB_OFFLINE"] = "1"

        kwargs: dict[str, Any] = {
            "device_map": "auto" if torch.cuda.is_available() else None,
            "dtype": torch.bfloat16 if torch.cuda.is_available() else torch.float32,
            "low_cpu_mem_usage": True,
            "use_kernels": False,
        }
        if is_local:
            kwargs["local_files_only"] = True
        else:
            kwargs["token"] = hf_token
        if LOAD_IN_4BIT and torch.cuda.is_available():
            from transformers import BitsAndBytesConfig

            kwargs["quantization_config"] = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_compute_dtype=torch.bfloat16,
                bnb_4bit_quant_type="nf4",
                bnb_4bit_use_double_quant=True,
            )

        try:
            processor = AutoProcessor.from_pretrained(
                load_source,
                **({"local_files_only": True} if is_local else {"token": hf_token}),
            )
            try:
                model = model_cls.from_pretrained(load_source, **kwargs)
            except TypeError:
                kwargs.pop("use_kernels", None)
                model = model_cls.from_pretrained(load_source, **kwargs)
        finally:
            if staged_dir:
                shutil.rmtree(staged_dir, ignore_errors=True)
        model.eval()
        _pipeline_cache["processor"] = processor
        _pipeline_cache["model"] = model
        logger.info(
            json.dumps(
                {
                    "event": "medgemma_loaded",
                    "model_id": MODEL_ID,
                    "cuda": torch.cuda.is_available(),
                    "quant_4bit": LOAD_IN_4BIT and torch.cuda.is_available(),
                    "load_sec": round(time.monotonic() - t0, 2),
                }
            )
        )
        return processor, model


def _ensure_llama_server() -> None:
    """Lazily launches the local llama.cpp CUDA server for MedGemma 2 26B-A4B MoE."""
    proc = _pipeline_cache.get("llama_proc")
    if proc is not None and proc.poll() is None:
        return

    with _load_lock:
        proc = _pipeline_cache.get("llama_proc")
        if proc is not None and proc.poll() is None:
            return

        if not os.path.isfile(GGUF_PATH):
            raise HTTPException(status_code=503, detail=f"MedGemma GGUF model not found at {GGUF_PATH}")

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
        if MMPROJ_PATH and os.path.isfile(MMPROJ_PATH):
            cmd.extend(["--mmproj", MMPROJ_PATH])

        t0 = time.monotonic()
        logger.info(
            json.dumps(
                {
                    "event": "llama_server_starting",
                    "model_id": MODEL_ID,
                    "has_mmproj": bool(MMPROJ_PATH and os.path.isfile(MMPROJ_PATH)),
                    "ctx_size": LLAMA_CTX_SIZE,
                    "parallel": LLAMA_PARALLEL,
                }
            )
        )
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)

        health_url = f"http://127.0.0.1:{LLAMA_SERVER_PORT}/health"
        deadline = time.monotonic() + 180.0
        while time.monotonic() < deadline:
            exit_code = proc.poll()
            if exit_code is not None:
                err_tail = ""
                try:
                    err_tail = (proc.stderr.read() if proc.stderr else "")[-600:]
                except Exception:
                    pass
                logger.error(json.dumps({"event": "llama_server_crashed", "exit_code": exit_code, "stderr_tail": err_tail}))
                raise HTTPException(
                    status_code=503,
                    detail=f"MedGemma llama-server exited during startup (code {exit_code})",
                )
            try:
                with urllib.request.urlopen(health_url, timeout=2.0) as resp:
                    if resp.status == 200:
                        _pipeline_cache["llama_proc"] = proc
                        logger.info(
                            json.dumps(
                                {
                                    "event": "llama_server_ready",
                                    "model_id": MODEL_ID,
                                    "load_sec": round(time.monotonic() - t0, 2),
                                }
                            )
                        )
                        return
            except Exception:
                time.sleep(0.5)

        proc.terminate()
        raise HTTPException(status_code=504, detail="Timed out waiting for MedGemma llama-server health")


def _strip_thought_blocks(text: str) -> str:
    cleaned = re.sub(r"<thought>[\s\S]*?</thought>", "", text, flags=re.IGNORECASE)
    cleaned = re.sub(r"<\|thought\|>[\s\S]*?<\|/thought\|>", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def _run_inference_llama_cpp(req: MedGemmaRequest) -> tuple[str, dict[str, int]]:
    _ensure_llama_server()

    data_uri: str | None = None
    if req.image_base64:
        raw_b64 = req.image_base64.strip()
        mime = (req.image_mime_type or "image/jpeg").strip().lower()
        if raw_b64.startswith("data:") and "," in raw_b64[:128]:
            header, raw_b64 = raw_b64.split(",", 1)
            if ";" in header:
                mime = header[5:].split(";", 1)[0].strip().lower() or mime
        try:
            base64.b64decode(raw_b64, validate=True)
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid base64 medical image payload") from exc
        if mime not in ("image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"):
            mime = "image/jpeg"
        data_uri = f"data:{mime};base64,{raw_b64}"

    formatted_messages: list[dict[str, Any]] = []
    last_user_idx = -1
    for i, m in enumerate(req.messages):
        if m.role == "user":
            last_user_idx = i

    for idx, msg in enumerate(req.messages):
        if idx == last_user_idx and data_uri is not None:
            formatted_messages.append(
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": data_uri}},
                        {"type": "text", "text": msg.content},
                    ],
                }
            )
        else:
            formatted_messages.append({"role": msg.role, "content": msg.content})

    payload = {
        "model": MODEL_ID,
        "messages": formatted_messages,
        "max_tokens": min(req.max_tokens, MAX_NEW_TOKENS_CAP),
        "temperature": req.temperature,
        "chat_template_kwargs": {"enable_thinking": req.enable_thinking},
    }

    http_req = urllib.request.Request(
        f"http://127.0.0.1:{LLAMA_SERVER_PORT}/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(http_req, timeout=240.0) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body_err = exc.read().decode("utf-8", errors="ignore")[:300]
        raise HTTPException(status_code=502, detail=f"MedGemma backend error ({exc.code}): {body_err}") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"MedGemma backend request failed: {str(exc)[:180]}") from exc

    choice = (parsed.get("choices") or [{}])[0]
    message = choice.get("message") or {}
    content = _strip_thought_blocks(str(message.get("content") or ""))
    if not content and message.get("reasoning_content"):
        content = _strip_thought_blocks(str(message.get("reasoning_content") or ""))

    raw_usage = parsed.get("usage") or {}
    prompt_tokens = int(raw_usage.get("prompt_tokens") or 0)
    completion_tokens = int(raw_usage.get("completion_tokens") or 0)
    usage = {
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": int(raw_usage.get("total_tokens") or (prompt_tokens + completion_tokens)),
    }
    return content, usage


def _run_inference(req: MedGemmaRequest) -> tuple[str, dict[str, int]]:
    if BACKEND == "llama_cpp":
        return _run_inference_llama_cpp(req)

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
            formatted_messages.append(
                {"role": msg.role, "content": [{"type": "text", "text": msg.content}]}
            )

    template_kwargs: dict[str, Any] = {
        "add_generation_prompt": True,
        "tokenize": True,
        "return_dict": True,
        "return_tensors": "pt",
    }
    try:
        inputs = processor.apply_chat_template(
            formatted_messages,
            enable_thinking=req.enable_thinking,
            **template_kwargs,
        )
    except TypeError:
        inputs = processor.apply_chat_template(formatted_messages, **template_kwargs)

    if torch.cuda.is_available():
        inputs = {k: v.to(model.device) if hasattr(v, "to") else v for k, v in inputs.items()}

    prompt_len = int(inputs["input_ids"].shape[-1])
    max_new = min(req.max_tokens, MAX_NEW_TOKENS_CAP)
    do_sample = req.temperature > 0.01

    gen_kwargs: dict[str, Any] = {
        "max_new_tokens": max_new,
        "do_sample": do_sample,
    }
    if do_sample:
        gen_kwargs["temperature"] = req.temperature

    with torch.inference_mode():
        output_ids = model.generate(**inputs, **gen_kwargs)

    generated_ids = output_ids[0][prompt_len:]
    if hasattr(processor, "parse_response"):
        raw_decoded = processor.decode(generated_ids, skip_special_tokens=False)
        try:
            parsed = processor.parse_response(raw_decoded, prefix=inputs["input_ids"])
            output_text = (
                str(parsed.get("content", "")).strip()
                if isinstance(parsed, dict)
                else str(parsed).strip()
            )
            if not output_text:
                output_text = processor.decode(generated_ids, skip_special_tokens=True).strip()
        except Exception:
            output_text = processor.decode(generated_ids, skip_special_tokens=True).strip()
    else:
        output_text = processor.decode(generated_ids, skip_special_tokens=True).strip()

    usage = {
        "prompt_tokens": prompt_len,
        "completion_tokens": int(generated_ids.shape[-1]),
        "total_tokens": prompt_len + int(generated_ids.shape[-1]),
    }
    return output_text, usage


@app.get("/status")
@app.get("/healthz")
def healthz() -> dict[str, Any]:
    is_loaded = (
        ("llama_proc" in _pipeline_cache and _pipeline_cache["llama_proc"].poll() is None)
        if BACKEND == "llama_cpp"
        else ("model" in _pipeline_cache)
    )
    return {
        "status": "ok",
        "model_id": MODEL_ID,
        "backend": BACKEND,
        "loaded": is_loaded,
        "quant_4bit": True if BACKEND == "llama_cpp" else LOAD_IN_4BIT,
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
