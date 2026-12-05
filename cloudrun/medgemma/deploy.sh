#!/usr/bin/env bash
# Deploy MedGemma 2 on Cloud Run with scale-to-zero NVIDIA L4 GPU ($0 idle!).
#
# Prerequisites:
#   1. Accept Google HAI-DEF MedGemma license on Hugging Face and store HF_TOKEN
#      in Google Cloud Secret Manager (`HF_TOKEN`) on project `aegis-health-app-90697`.
#   2. Grant Cloud Run Invoker (`roles/run.invoker`) ONLY to the Edge Worker service account.
#
# Usage:
#   ./cloudrun/medgemma/deploy.sh [asia-southeast1|asia-south1] [google/medgemma-2-e4b-it|google/medgemma-2-26b-a4b-it]

set -euo pipefail

ACCOUNT="dhurianiket@gmail.com"
PROJECT="aegis-health-app-90697"
REGION="${1:-asia-southeast1}"
MODEL_ID="${2:-google/medgemma-2-e4b-it}"
SERVICE_NAME="aegis-medgemma-l4"

echo "Deploying ${SERVICE_NAME} (${MODEL_ID}) to ${REGION} on ${PROJECT} (min-instances=0, max-instances=1, L4 GPU)..."

gcloud run deploy "${SERVICE_NAME}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --source="$(dirname "$0")" \
  --gpu=1 \
  --gpu-type=nvidia-l4 \
  --cpu=8 \
  --memory=32Gi \
  --min-instances=0 \
  --max-instances=1 \
  --concurrency=4 \
  --timeout=300 \
  --no-cpu-throttling \
  --no-allow-unauthenticated \
  --set-env-vars="MEDGEMMA_MODEL_ID=${MODEL_ID},MEDGEMMA_LOAD_IN_4BIT=true" \
  --set-secrets="HF_TOKEN=HF_TOKEN:latest"

echo ""
echo "Deployment complete. Next steps:"
echo "  1. Copy the private Cloud Run URL into Cloudflare Worker secret MEDGEMMA_CLOUDRUN_URL."
echo "  2. Set MEDGEMMA_ENABLED=\"true\" in workers/aegishealthai-edge/wrangler.json."
