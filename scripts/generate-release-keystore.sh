#!/usr/bin/env bash
# Generates a permanent Android release keystore for SVR Engineering APKs.
# Run locally on your computer (NEVER commit the generated .jks file or passwords!).
set -euo pipefail

KEYSTORE_FILE="${1:-svr-engineering-release.jks}"
ALIAS="${2:-svr_suite}"

if [ -f "$KEYSTORE_FILE" ]; then
  echo "Error: $KEYSTORE_FILE already exists. Remove or specify a different filename."
  exit 1
fi

read -rsp "Enter strong KEYSTORE password (min 8 chars): " STORE_PW
echo
read -rsp "Confirm KEYSTORE password: " STORE_PW_CONFIRM
echo
if [ "$STORE_PW" != "$STORE_PW_CONFIRM" ] || [ ${#STORE_PW} -lt 8 ]; then
  echo "Error: Passwords do not match or are shorter than 8 characters."
  exit 1
fi

keytool -genkeypair -v \
  -keystore "$KEYSTORE_FILE" \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -storepass "$STORE_PW" \
  -keypass "$STORE_PW" \
  -dname "CN=SVR Engineering, OU=Workforce Suite, O=SVR Engineering, L=Gurugram, ST=HR, C=IN"

echo
echo "=== DONE! Add these 3 secrets to GitHub (ritik-analytics/Staff-Support) ==="
echo "Settings -> Secrets and variables -> Actions -> New repository secret:"
echo "  1. KEYSTORE_BASE64   : output of -> base64 -w 0 $KEYSTORE_FILE"
echo "  2. KEYSTORE_PASSWORD : (your chosen password)"
echo "  3. KEY_PASSWORD      : (same password)"
echo
echo "Or using GitHub CLI:"
echo "  base64 -w 0 $KEYSTORE_FILE | gh secret set KEYSTORE_BASE64 -R ritik-analytics/Staff-Support"
echo "  gh secret set KEYSTORE_PASSWORD -R ritik-analytics/Staff-Support"
echo "  gh secret set KEY_PASSWORD -R ritik-analytics/Staff-Support"
echo
echo "IMPORTANT: Store $KEYSTORE_FILE safely offline (Google Drive/password manager) and NEVER commit it to git."
