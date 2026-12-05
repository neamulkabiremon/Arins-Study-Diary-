#!/usr/bin/env bash
# Generate CloudFront RSA key pair for media signed URLs (idempotent).
# Writes: backend/.secrets/media-cf/{private_key.pem,public_key.pem,key-pair-id.txt}
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DIR="$ROOT/backend/.secrets/media-cf"
mkdir -p "$DIR"

PRIV="$DIR/private_key.pem"
PUB="$DIR/public_key.pem"
ID_FILE="$DIR/key-pair-id.txt"

if [[ ! -f "$PRIV" || ! -f "$PUB" ]]; then
  echo "Generating new CloudFront media signing key pair…"
  openssl genrsa -out "$PRIV" 2048
  openssl rsa -pubout -in "$PRIV" -out "$PUB"
  chmod 600 "$PRIV"
fi

# Stable caller / name hint (CloudFront PublicKey Name); real KeyPairId comes from stack output after deploy.
if [[ ! -f "$ID_FILE" ]]; then
  echo "arins-diary-media-v1" > "$ID_FILE"
fi

echo "Media CF keys ready:"
echo "  $PUB"
echo "  $PRIV"
