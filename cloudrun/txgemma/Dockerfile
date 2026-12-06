# Image-Streamed Scale-to-Zero L4 GPU Container for Google HAI-DEF TxGemma 9B Chat
# Runs near-lossless Q6_K quantization (7.59 GB) on llama.cpp CUDA behind Aegis's
# FastAPI contract (/status, /v1/txgemma/infer) with zero runtime HF token.
FROM ghcr.io/ggml-org/llama.cpp:server-cuda

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080 \
    TXGEMMA_MODEL_ID=google/txgemma-9b-chat \
    TXGEMMA_GGUF_PATH=/opt/models/txgemma-9b-chat/google_txgemma-9b-chat-Q6_K.gguf \
    TXGEMMA_QUANT=Q6_K \
    LLAMA_CTX_SIZE=8192 \
    LLAMA_PARALLEL=2

RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 python3-pip ca-certificates && \
    rm -rf /var/lib/apt/lists/* && \
    pip3 install --no-cache-dir --break-system-packages \
      fastapi==0.115.6 "uvicorn[standard]==0.34.0" pydantic==2.10.4

WORKDIR /app
COPY weights/txgemma-9b-chat /opt/models/txgemma-9b-chat
COPY app.py /app/app.py

EXPOSE 8080
ENTRYPOINT []
CMD ["python3", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1"]
