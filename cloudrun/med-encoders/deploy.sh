#!/usr/bin/env bash
# Deploy shared MedSigLIP-448 + HeAR microservice on scale-to-zero Cloud Run NVIDIA L4 GPU ($0 idle!).
#
# Usage:
#   ./cloudrun/med-encoders/deploy.sh [asia-southeast1|asia-south1]

set -euo pipefail

ACCOUNT="dhurianiket@gmail.com"
PROJECT="aegis-health-app-90697"
REGION="${1:-asia-southeast1}"
SERVICE_NAME="aegis-med-encoders-l4"

echo "Deploying ${SERVICE_NAME} (MedSigLIP-448 + HeAR) to ${REGION} on ${PROJECT} (min-instances=0, max-instances=1, L4 GPU)..."

gcloud run deploy "${SERVICE_NAME}" \
  --account="${ACCOUNT}" \
  --project="${PROJECT}" \
  --region="${REGION}" \
  --source="$(dirname "$0")" \
  --gpu=1 \
  --gpu-type=nvidia-l4 \
  --cpu=4 \
  --memory=16Gi \
  --min-instances=0 \
  --max-instances=1 \
  --concurrency=4 \
  --timeout=180 \
  --no-cpu-throttling \
  --no-allow-unauthenticated \
  --set-env-vars="MEDSIGLIP_MODEL_ID=google/medsiglip-448,HEAR_MODEL_ID=google/hear" \
  --set-secrets="HF_TOKEN=HF_TOKEN:latest"

echo ""
echo "Deployment complete. Next steps:"
echo "  1. Copy the private Cloud Run URL into Cloudflare Worker secret MED_ENCODERS_CLOUDRUN_URL."
echo "  2. Set MED_ENCODERS_ENABLED=\"true\" in workers/aegishealthai-edge/wrangler.json."
