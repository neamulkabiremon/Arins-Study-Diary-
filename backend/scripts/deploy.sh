#!/usr/bin/env bash
# Deploy Arin's Study Diary API to AWS Lambda (pay-per-request).
# Usage: from repo root:  npm run backend:deploy
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BACKEND="$ROOT/backend"
ENV_FILE="$ROOT/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE"
  exit 1
fi

# Preserve CLI overrides so `.env` cannot clobber an intentional region/stack switch.
# Use +isset so empty strings (e.g. API_CUSTOM_DOMAIN='') still win over .env.
[[ "${AWS_REGION+isset}" == "isset" ]] && PRESERVE_AWS_REGION="$AWS_REGION" && HAD_AWS_REGION=1 || HAD_AWS_REGION=0
[[ "${STACK_NAME+isset}" == "isset" ]] && PRESERVE_STACK_NAME="$STACK_NAME" && HAD_STACK_NAME=1 || HAD_STACK_NAME=0
[[ "${API_CERTIFICATE_ARN+isset}" == "isset" ]] && PRESERVE_API_CERTIFICATE_ARN="$API_CERTIFICATE_ARN" && HAD_API_CERTIFICATE_ARN=1 || HAD_API_CERTIFICATE_ARN=0
[[ "${API_CUSTOM_DOMAIN+isset}" == "isset" ]] && PRESERVE_API_CUSTOM_DOMAIN="$API_CUSTOM_DOMAIN" && HAD_API_CUSTOM_DOMAIN=1 || HAD_API_CUSTOM_DOMAIN=0
[[ "${ENABLE_REMINDER_TICK+isset}" == "isset" ]] && PRESERVE_ENABLE_REMINDER_TICK="$ENABLE_REMINDER_TICK" && HAD_ENABLE_REMINDER_TICK=1 || HAD_ENABLE_REMINDER_TICK=0
[[ "${PROVISIONED_CONCURRENCY+isset}" == "isset" ]] && PRESERVE_PROVISIONED_CONCURRENCY="$PROVISIONED_CONCURRENCY" && HAD_PROVISIONED_CONCURRENCY=1 || HAD_PROVISIONED_CONCURRENCY=0
[[ "${BEDROCK_MODEL_ID+isset}" == "isset" ]] && PRESERVE_BEDROCK_MODEL_ID="$BEDROCK_MODEL_ID" && HAD_BEDROCK_MODEL_ID=1 || HAD_BEDROCK_MODEL_ID=0
[[ "${BEDROCK_MAIL_MODEL_ID+isset}" == "isset" ]] && PRESERVE_BEDROCK_MAIL_MODEL_ID="$BEDROCK_MAIL_MODEL_ID" && HAD_BEDROCK_MAIL_MODEL_ID=1 || HAD_BEDROCK_MAIL_MODEL_ID=0
[[ "${BEDROCK_OPUS_MODEL_ID+isset}" == "isset" ]] && PRESERVE_BEDROCK_OPUS_MODEL_ID="$BEDROCK_OPUS_MODEL_ID" && HAD_BEDROCK_OPUS_MODEL_ID=1 || HAD_BEDROCK_OPUS_MODEL_ID=0

# Parse .env without bash expanding $ in passwords
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
  key="${line%%=*}"
  val="${line#*=}"
  key="$(echo "$key" | xargs)"
  if [[ "$val" =~ ^\".*\"$ ]]; then
    val="${val:1:${#val}-2}"
  elif [[ "$val" =~ ^\'.*\'$ ]]; then
    val="${val:1:${#val}-2}"
  fi
  export "$key=$val"
done < "$ENV_FILE"

# Re-apply CLI overrides after .env load (including empty values)
[[ "$HAD_AWS_REGION" == "1" ]] && export AWS_REGION="$PRESERVE_AWS_REGION"
[[ "$HAD_STACK_NAME" == "1" ]] && export STACK_NAME="$PRESERVE_STACK_NAME"
[[ "$HAD_API_CERTIFICATE_ARN" == "1" ]] && export API_CERTIFICATE_ARN="$PRESERVE_API_CERTIFICATE_ARN"
[[ "$HAD_API_CUSTOM_DOMAIN" == "1" ]] && export API_CUSTOM_DOMAIN="$PRESERVE_API_CUSTOM_DOMAIN"
[[ "$HAD_ENABLE_REMINDER_TICK" == "1" ]] && export ENABLE_REMINDER_TICK="$PRESERVE_ENABLE_REMINDER_TICK"
[[ "$HAD_PROVISIONED_CONCURRENCY" == "1" ]] && export PROVISIONED_CONCURRENCY="$PRESERVE_PROVISIONED_CONCURRENCY"
[[ "$HAD_BEDROCK_MODEL_ID" == "1" ]] && export BEDROCK_MODEL_ID="$PRESERVE_BEDROCK_MODEL_ID"
[[ "$HAD_BEDROCK_MAIL_MODEL_ID" == "1" ]] && export BEDROCK_MAIL_MODEL_ID="$PRESERVE_BEDROCK_MAIL_MODEL_ID"
[[ "$HAD_BEDROCK_OPUS_MODEL_ID" == "1" ]] && export BEDROCK_OPUS_MODEL_ID="$PRESERVE_BEDROCK_OPUS_MODEL_ID"

: "${MONGODB_URI:?Set MONGODB_URI in .env}"
: "${APP_JWT_SECRET:?Set APP_JWT_SECRET in .env}"
: "${ARIN_EMAIL:?Set ARIN_EMAIL in .env}"
: "${ARIN_PASSWORD:?Set ARIN_PASSWORD in .env}"
: "${EMON_EMAIL:?Set EMON_EMAIL in .env}"
: "${EMON_PASSWORD:?Set EMON_PASSWORD in .env}"

REGION="${AWS_REGION:-us-east-1}"
STACK="${STACK_NAME:-arins-study-diary-api}"
# Prefer region-friendly inference profiles when deploying outside us-east-1.
if [[ "$REGION" == "us-east-1" ]]; then
  MODEL="${BEDROCK_MODEL_ID:-us.anthropic.claude-sonnet-4-6}"
  MAIL_MODEL="${BEDROCK_MAIL_MODEL_ID:-us.anthropic.claude-haiku-4-5-20251001-v1:0}"
  OPUS_MODEL="${BEDROCK_OPUS_MODEL_ID:-us.anthropic.claude-opus-4-5-20251101-v1:0}"
else
  MODEL="${BEDROCK_MODEL_ID:-global.anthropic.claude-sonnet-4-6}"
  MAIL_MODEL="${BEDROCK_MAIL_MODEL_ID:-global.anthropic.claude-haiku-4-5-20251001-v1:0}"
  OPUS_MODEL="${BEDROCK_OPUS_MODEL_ID:-global.anthropic.claude-opus-4-5-20251101-v1:0}"
  # .env may still hold us-east-1 inference profiles; those IDs are invalid in Mumbai.
  MODEL="${MODEL/us.anthropic./global.anthropic.}"
  MAIL_MODEL="${MAIL_MODEL/us.anthropic./global.anthropic.}"
  OPUS_MODEL="${OPUS_MODEL/us.anthropic./global.anthropic.}"
fi
ENABLE_TICK="${ENABLE_REMINDER_TICK:-true}"
# Use on-demand Lambda unless explicitly overridden.
PROVISIONED_CONCURRENCY="${PROVISIONED_CONCURRENCY:-0}"
MAIL_AI_FLAG="${MAIL_AI:-true}"
# * until Vercel URL is known; redeploy with real origin later if desired
ORIGIN="${ALLOWED_ORIGIN_DEPLOY:-*}"
DB_NAME="${MONGODB_DB_NAME:-arins_study_diary}"

cd "$BACKEND"
npm install
npm run build

# CloudFront media signing keys → SSM (CloudFormation resolves EncodedKey from SSM)
bash "$BACKEND/scripts/ensure-media-keys.sh"
MEDIA_CF_DIR="$BACKEND/.secrets/media-cf"
PUB_PEM_FILE="$MEDIA_CF_DIR/public_key.pem"
PRIV_PEM_FILE="$MEDIA_CF_DIR/private_key.pem"
SSM_PUB="${MEDIA_PUBLIC_KEY_SSM:-/arins-diary/media/cf-public-key}"
SSM_PRIV="${MEDIA_PRIVATE_KEY_SSM:-/arins-diary/media/cf-private-key}"
echo "Upserting media signing PEMs in SSM ($SSM_PUB, $SSM_PRIV)…"
aws ssm put-parameter \
  --region "$REGION" \
  --name "$SSM_PUB" \
  --type String \
  --value "file://$PUB_PEM_FILE" \
  --overwrite >/dev/null
aws ssm put-parameter \
  --region "$REGION" \
  --name "$SSM_PRIV" \
  --type SecureString \
  --value "file://$PRIV_PEM_FILE" \
  --overwrite >/dev/null
# Phase 4 default: S3 writes only; GridFS read fallback remains in code until Phase 5.
PHOTO_STORAGE_MODE="${PHOTO_STORAGE:-s3}"
MEDIA_SIGNING_ENABLED="${MEDIA_SIGNING_ENABLED:-true}"

OVERRIDE_ARGS=(
  "MongoDbUri=${MONGODB_URI}"
  "MongoDbName=${DB_NAME}"
  "AppJwtSecret=${APP_JWT_SECRET}"
  "ArinEmail=${ARIN_EMAIL}"
  "ArinPassword=${ARIN_PASSWORD}"
  "EmonEmail=${EMON_EMAIL}"
  "EmonPassword=${EMON_PASSWORD}"
  "BedrockModelId=${MODEL}"
  "BedrockMailModelId=${MAIL_MODEL}"
  "BedrockOpusModelId=${OPUS_MODEL}"
  "MailAi=${MAIL_AI_FLAG}"
  "AllowedOrigin=${ORIGIN}"
  "DiaryAppUrl=${DIARY_APP_URL_DEPLOY:-https://www.frogoday.com}"
  "SmtpHost=${SMTP_HOST:-}"
  "SmtpPort=${SMTP_PORT:-587}"
  "SmtpUser=${SMTP_USER:-}"
  "SmtpPass=${SMTP_PASS:-}"
  "SmtpFrom=${SMTP_FROM_EMAIL:-frogo@frogoday.com}"
  "ReminderCronSecret=${REMINDER_CRON_SECRET:-}"
  "GoogleClientId=${GOOGLE_CLIENT_ID:-}"
  "GoogleClientSecret=${GOOGLE_CLIENT_SECRET:-}"
  "GoogleRedirectUri=${GOOGLE_REDIRECT_URI_DEPLOY:-https://www.frogoday.com/api/auth/gmail/callback}"
  "GmailUsdToTk=${GMAIL_USD_TO_TK:-122}"
  "PhotoStorage=${PHOTO_STORAGE_MODE}"
  "MediaSigningEnabled=${MEDIA_SIGNING_ENABLED}"
  "MediaPublicKeySsmParam=${SSM_PUB}"
  "MediaPrivateKeySsmParam=${SSM_PRIV}"
  "EnableReminderTick=${ENABLE_TICK}"
  "ProvisionedConcurrency=${PROVISIONED_CONCURRENCY}"
)

# Optional custom API domain (only when ACM ARN is set — empty breaks sam overrides)
if [[ -n "${API_CERTIFICATE_ARN:-}" ]]; then
  CERT_REGION="$(echo "$API_CERTIFICATE_ARN" | cut -d: -f4)"
  if [[ -n "$CERT_REGION" && "$CERT_REGION" != "$REGION" ]]; then
    echo "API_CERTIFICATE_ARN is in $CERT_REGION but deploy region is $REGION." >&2
    echo "Pass the regional ACM cert, e.g. API_CERTIFICATE_ARN=arn:aws:acm:${REGION}:..." >&2
    exit 1
  fi
  OVERRIDE_ARGS+=(
    "ApiCustomDomain=${API_CUSTOM_DOMAIN:-api.frogoday.com}"
    "ApiCertificateArn=${API_CERTIFICATE_ARN}"
  )
fi

echo "Deploying stack=$STACK region=$REGION PHOTO_STORAGE=${PHOTO_STORAGE_MODE} ..."
sam deploy \
  --template-file template.yaml \
  --stack-name "$STACK" \
  --region "$REGION" \
  --capabilities CAPABILITY_IAM \
  --resolve-s3 \
  --no-confirm-changeset \
  --no-fail-on-empty-changeset \
  --parameter-overrides "${OVERRIDE_ARGS[@]}"

echo ""
echo "API URL:"
aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiEndpoint'].OutputValue" \
  --output text
echo "Media bucket:"
aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='MediaBucketName'].OutputValue" \
  --output text
echo "Media CloudFront:"
aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='MediaCloudFrontDomain'].OutputValue" \
  --output text
echo "Media CF Key Pair Id:"
aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query "Stacks[0].Outputs[?OutputKey=='MediaCloudFrontKeyPairId'].OutputValue" \
  --output text
