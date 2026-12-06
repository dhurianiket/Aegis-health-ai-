#!/usr/bin/env bash
# Deploy Google HAI-DEF TxGemma 9B Chat on Cloud Run with scale-to-zero NVIDIA L4 GPU ($0 idle!).
#
# Bakes near-lossless Q6_K GGUF (7.59 GB) on llama.cpp CUDA into Artifact Registry in
# asia-southeast1 so Cloud Run Image Streaming achieves fast cold starts (~15-25s) with
# ZERO runtime HF token and private IAM restricted exclusively to aegis-edge-ai.
#
# Usage:
#   ./cloudrun/txgemma/deploy.sh [asia-southeast1]

set -euo pipefail

ACCOUNT="dhurianiket@gmail.com"
PROJECT="aegis-health-app-90697"
REGION="${1:-asia-southeast1}"
SERVICE_NAME="aegis-txgemma-l4"
EDGE_SA="aegis-edge-ai@aegis-health-app-90697.iam.gserviceaccount.com"
DIR="$(cd "$(dirname "$0")" && pwd)"
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE_NAME}:9b-chat-q6"

echo "Building image-streamed ${SERVICE_NAME} (${IMAGE_URI}) via Cloud Build in ${REGION}..."
gcloud builds submit "${DIR}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --config="${DIR}/cloudbuild.yaml" \
  --quiet

echo "Deploying ${SERVICE_NAME} from ${IMAGE_URI} (min-instances=0, max-instances=1, L4 GPU, zero runtime HF token)..."
gcloud run deploy "${SERVICE_NAME}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --image="${IMAGE_URI}" \
  --gpu=1 \
  --gpu-type=nvidia-l4 \
  --no-gpu-zonal-redundancy \
  --cpu=8 \
  --memory=32Gi \
  --min-instances=0 \
  --max-instances=1 \
  --concurrency=4 \
  --timeout=300 \
  --no-cpu-throttling \
  --no-allow-unauthenticated \
  --clear-volumes \
  --clear-volume-mounts \
  --clear-secrets \
  --set-env-vars="TXGEMMA_MODEL_ID=google/txgemma-9b-chat,TXGEMMA_GGUF_PATH=/opt/models/txgemma-9b-chat/google_txgemma-9b-chat-Q6_K.gguf,TXGEMMA_QUANT=Q6_K,LLAMA_CTX_SIZE=8192,LLAMA_PARALLEL=2" \
  --quiet

echo "Granting private roles/run.invoker exclusively to ${EDGE_SA}..."
gcloud run services add-iam-policy-binding "${SERVICE_NAME}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --member="serviceAccount:${EDGE_SA}" \
  --role="roles/run.invoker" \
  --quiet

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --format='value(status.url)')"
echo "TxGemma 9B live private URL: ${SERVICE_URL}"
