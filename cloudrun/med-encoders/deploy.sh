#!/usr/bin/env bash
# Deploy shared MedSigLIP-448 + HeAR microservice on scale-to-zero Cloud Run NVIDIA L4 GPU ($0 idle!).
#
# Bakes MedSigLIP-448 + HeAR weights from regional GCS (`gs://aegis-haidef-weights-sg`) into
# Artifact Registry so Cloud Run Image Streaming boots in ~10-15s with zero runtime HF tokens.
#
# Usage:
#   ./cloudrun/med-encoders/deploy.sh [asia-southeast1]

set -euo pipefail

ACCOUNT="dhurianiket@gmail.com"
PROJECT="aegis-health-app-90697"
REGION="${1:-asia-southeast1}"
SERVICE_NAME="aegis-med-encoders-l4"
DIR="$(cd "$(dirname "$0")" && pwd)"
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT}/cloud-run-source-deploy/${SERVICE_NAME}:baked"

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
  --cpu=4 \
  --memory=16Gi \
  --min-instances=0 \
  --max-instances=1 \
  --concurrency=4 \
  --timeout=180 \
  --no-cpu-throttling \
  --no-allow-unauthenticated \
  --clear-volumes \
  --clear-volume-mounts \
  --clear-secrets \
  --set-env-vars="MEDSIGLIP_MODEL_ID=/opt/models/medsiglip-448,HEAR_MODEL_ID=/opt/models/hear,HF_HUB_OFFLINE=1" \
  --quiet

echo ""
echo "Deployment complete. Next steps:"
echo "  1. Copy the private Cloud Run URL into Cloudflare Worker secret MED_ENCODERS_CLOUDRUN_URL."
echo "  2. Set MED_ENCODERS_ENABLED=\"true\" in workers/aegishealthai-edge/wrangler.json."
