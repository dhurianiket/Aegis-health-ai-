#!/usr/bin/env bash
# Deploy MedGemma 2 on Cloud Run with scale-to-zero NVIDIA L4 GPU ($0 idle!).
#
# By default, bakes weights from regional GCS (`gs://aegis-haidef-weights-sg`) into an
# Artifact Registry image in the same region so Cloud Run Image Streaming achieves fast
# cold starts (~20-35s) instead of Cloud Run's ~55 MiB/s GCS egress cap.
#
# Usage:
#   ./cloudrun/medgemma/deploy.sh [asia-southeast1] [baked|google/medgemma-2-26B-A4B-it]

set -euo pipefail

ACCOUNT="dhurianiket@gmail.com"
PROJECT="aegis-health-app-90697"
REGION="${1:-asia-southeast1}"
MODE="${2:-baked}"
SERVICE_NAME="aegis-medgemma-l4"
DIR="$(cd "$(dirname "$0")" && pwd)"

if [[ "${MODE}" == "baked" || "${MODE}" == "/opt/models/medgemma-2-E4B-it" || "${MODE}" == "google/medgemma-2-E4B-it" ]]; then
  IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE_NAME}:e4b-baked"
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
    --set-env-vars="MEDGEMMA_MODEL_ID=/opt/models/medgemma-2-E4B-it,MEDGEMMA_LOAD_IN_4BIT=false,HF_HUB_OFFLINE=1" \
    --quiet
  echo "Deployment complete."
  exit 0
fi

LOAD_4BIT="false"
if [[ "${MODE}" == *"26B"* || "${MODE}" == *"27b"* ]]; then
  LOAD_4BIT="true"
fi

echo "Deploying ${SERVICE_NAME} (${MODE}, 4bit=${LOAD_4BIT}) from source to ${REGION} on ${PROJECT}..."
gcloud run deploy "${SERVICE_NAME}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --source="${DIR}" \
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
  --add-volume="name=models,type=cloud-storage,bucket=aegis-haidef-weights-sg,readonly=true" \
  --add-volume-mount="volume=models,mount-path=/models" \
  --set-env-vars="MEDGEMMA_MODEL_ID=${MODE},MEDGEMMA_LOAD_IN_4BIT=${LOAD_4BIT}" \
  --set-secrets="HF_TOKEN=HF_TOKEN:latest" \
  --quiet

echo "Deployment complete."
