#!/usr/bin/env bash
# Deploy MedGemma 2 on Cloud Run with scale-to-zero NVIDIA L4 GPU ($0 idle!).
#
# Default mode (`26b-baked`): bakes Google HAI-DEF MedGemma 2 26B-A4B MoE
# (Unsloth Dynamic 3.0 UD-Q4_K_XL 15.84 GB + lossless mmproj-BF16 1.11 GB) on
# llama.cpp CUDA into an Artifact Registry image in asia-southeast1 so Cloud Run
# Image Streaming achieves fast cold starts (~20-35s) with ZERO runtime HF token.
#
# Usage:
#   ./cloudrun/medgemma/deploy.sh [asia-southeast1] [26b-baked|e4b-baked]

set -euo pipefail

ACCOUNT="dhurianiket@gmail.com"
PROJECT="aegis-health-app-90697"
REGION="${1:-asia-southeast1}"
MODE="${2:-26b-baked}"
SERVICE_NAME="aegis-medgemma-l4"
DIR="$(cd "$(dirname "$0")" && pwd)"

if [[ "${MODE}" == "26b-baked" || "${MODE}" == "google/medgemma-2-26B-A4B-it" ]]; then
  IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE_NAME}:26b-a4b-q4"
  echo "Building image-streamed ${SERVICE_NAME} 26B-A4B MoE (${IMAGE_URI}) via Cloud Build in ${REGION}..."
  gcloud builds submit "${DIR}" \
    --account="${ACCOUNT}" \
    --project="${PROJECT}" \
    --region="${REGION}" \
    --config="${DIR}/cloudbuild.26b.yaml" \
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
    --concurrency=2 \
    --timeout=300 \
    --no-cpu-throttling \
    --no-allow-unauthenticated \
    --clear-volumes \
    --clear-volume-mounts \
    --clear-secrets \
    --set-env-vars="MEDGEMMA_BACKEND=llama_cpp,MEDGEMMA_MODEL_ID=google/medgemma-2-26B-A4B-it,MEDGEMMA_GGUF_PATH=/opt/models/medgemma-2-26B-A4B-it/medgemma-2-26B-A4B-it-UD-Q4_K_XL.gguf,MEDGEMMA_MMPROJ_PATH=/opt/models/medgemma-2-26B-A4B-it/mmproj-BF16.gguf,LLAMA_CTX_SIZE=8192,LLAMA_PARALLEL=2" \
    --quiet
  echo "Deployment complete."
  exit 0
fi

if [[ "${MODE}" == "e4b-baked" || "${MODE}" == "baked" || "${MODE}" == "/opt/models/medgemma-2-E4B-it" || "${MODE}" == "google/medgemma-2-E4B-it" ]]; then
  IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE_NAME}:e4b-baked"
  echo "Building image-streamed ${SERVICE_NAME} E4B (${IMAGE_URI}) via Cloud Build in ${REGION}..."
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
    --set-env-vars="MEDGEMMA_BACKEND=transformers,MEDGEMMA_MODEL_ID=/opt/models/medgemma-2-E4B-it,MEDGEMMA_LOAD_IN_4BIT=false,HF_HUB_OFFLINE=1" \
    --quiet
  echo "Deployment complete."
  exit 0
fi

echo "Unsupported mode: ${MODE}. Use 26b-baked or e4b-baked." >&2
exit 1
