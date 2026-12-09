#!/usr/bin/env bash
# Shotroom cPanel / LiteSpeed Production Deploy Helper
# Usage:
#   SHOTROOM_SSH=agentics@192.250.235.44 \
#   SHOTROOM_WEBROOT=/home/agentics/shotroom_agentics_forum \
#   SHOTROOM_HOST=shotroom.agentics.forum \
#   bash scripts/deploy-cpanel.sh

set -euo pipefail

SSH_TARGET="${SHOTROOM_SSH:-agentics@192.250.235.44}"
WEBROOT="${SHOTROOM_WEBROOT:-/home/agentics/shotroom_agentics_forum}"
VHOST="${SHOTROOM_HOST:-shotroom.agentics.forum}"

echo "[shotroom-deploy] 1/4 Building production bundle..."
yarn typecheck
yarn build

echo "[shotroom-deploy] 2/4 Uploading dist/ and PHP 8.2 API to ${SSH_TARGET}:${WEBROOT}..."
ssh -o BatchMode=yes "${SSH_TARGET}" "mkdir -p '${WEBROOT}/api' '${WEBROOT}/assets'"
scp -o BatchMode=yes -r dist/* "${SSH_TARGET}:${WEBROOT}/"
scp -o BatchMode=yes deploy/cpanel/.htaccess "${SSH_TARGET}:${WEBROOT}/.htaccess"
scp -o BatchMode=yes deploy/cpanel/api/ai-proxy.php "${SSH_TARGET}:${WEBROOT}/api/ai-proxy.php"
scp -o BatchMode=yes deploy/cpanel/api/health.php "${SSH_TARGET}:${WEBROOT}/api/health.php"

echo "[shotroom-deploy] 3/4 Enforcing LiteSpeed-safe permissions & PHP syntax checks..."
ssh -o BatchMode=yes "${SSH_TARGET}" bash -s <<EOF
set -euo pipefail
chmod 755 "${WEBROOT}" "${WEBROOT}/api" "${WEBROOT}/assets"
find "${WEBROOT}" -maxdepth 2 -type f -exec chmod 644 {} +
php -l "${WEBROOT}/api/ai-proxy.php"
php -l "${WEBROOT}/api/health.php"
EOF

echo "[shotroom-deploy] 4/4 Running live HTTP smoke checks..."
ssh -o BatchMode=yes "${SSH_TARGET}" bash -s <<EOF
set -euo pipefail
code_index=\$(curl -s -o /dev/null -w '%{http_code}' -H "Host: ${VHOST}" http://127.0.0.1/)
code_health=\$(curl -s -o /dev/null -w '%{http_code}' -H "Host: ${VHOST}" http://127.0.0.1/api/health)
code_ssrf=\$(curl -s -o /dev/null -w '%{http_code}' -X POST -H "Host: ${VHOST}" -H "Content-Type: application/json" -d '{"url":"http://169.254.169.254/latest/meta-data"}' http://127.0.0.1/api/ai-proxy)
echo "INDEX=\${code_index} HEALTH=\${code_health} SSRF_GUARD=\${code_ssrf}"
test "\${code_index}" = "200"
test "\${code_health}" = "200"
test "\${code_ssrf}" = "403"
EOF

echo "[shotroom-deploy] Done! Live deployment verified for ${VHOST}."
