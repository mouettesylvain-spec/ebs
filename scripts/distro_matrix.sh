#!/usr/bin/env bash
# Runs the unit + integration + e2e tests inside one container per Linux distribution and prints
# a Markdown table for site/src/content/docs/start/platforms.mdx.
#
#   EBS_TEST_PG_URL=postgresql+psycopg://ebs:ebs@localhost:5433/ebs scripts/distro_matrix.sh [image…]
#
# Needs Docker and network access (distro packages, uv's Python, PyPI). The working tree (tracked
# and untracked, not ignored) is copied in, so uncommitted changes are tested too. Containers use
# the host network so they reach the PostgreSQL server at EBS_TEST_PG_URL. The S3 tests are left
# out: they start their own server with Docker, which is not available inside the container.
set -euo pipefail

: "${EBS_TEST_PG_URL:?set EBS_TEST_PG_URL to a PostgreSQL server reachable from the host network}"
PYTEST_SELECT="${PYTEST_SELECT:-(unit or integration) and not perf}"
OUT="${OUT:-$(mktemp -d)}"
UV_BIN="$(command -v uv)"
IMAGES=("$@")
if [ ${#IMAGES[@]} -eq 0 ]; then
  IMAGES=(ubuntu:20.04 ubuntu:22.04 ubuntu:24.04 debian:12 almalinux:8 almalinux:9
          quay.io/centos/centos:stream9 quay.io/centos/centos:stream10 fedora:latest
          opensuse/leap:15 opensuse/tumbleweed:latest archlinux:latest)
fi
cd "$(git rev-parse --show-toplevel)"

# Runs inside the container: install the few system tools the tests and examples use, then test.
# python3 and openssl are test prerequisites only (the fake Questa tools and the certificate
# script); EBS itself runs on uv's Python.
read -r -d '' INNER <<'EOF' || true
set -eu
# The distribution's own python3, before we install one for the tests.
sys_py="$(python3 --version 2>/dev/null | cut -d' ' -f2 || true)"
pkgs="git make gawk sed findutils diffutils procps tar gzip which python3 openssl util-linux"
if command -v apt-get >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq && apt-get install -y -qq git make gawk sed findutils diffutils procps tar gzip python3 openssl ca-certificates >/dev/null
elif command -v dnf >/dev/null; then
  dnf install -y -q $pkgs procps-ng ca-certificates >/dev/null 2>&1 || dnf install -y -q git make gawk sed findutils diffutils procps-ng tar gzip which python3 openssl util-linux >/dev/null
elif command -v zypper >/dev/null; then
  zypper -q -n install $pkgs ca-certificates >/dev/null
elif command -v pacman >/dev/null; then
  pacman -Sy --noconfirm -q git make gawk sed findutils diffutils procps-ng tar gzip which python openssl util-linux >/dev/null
fi
. /etc/os-release
echo "META|${PRETTY_NAME}|$(ldd --version 2>&1 | head -1 | grep -oE '[0-9]+\.[0-9]+$')|${sys_py:-none}|$(uname -r)"
mkdir /work && cd /work && tar -x
useradd -m tester 2>/dev/null || adduser -D tester
chown -R tester /work
# Tests must not run as root: the CAS and sandbox tests check permissions.
su tester -c "cd /work && export UV_PYTHON=${UV_PYTHON:-3.13} UV_FROZEN=1 EBS_TEST_PG_URL='$EBS_TEST_PG_URL' \
  && uv sync -q --all-extras && . .venv/bin/activate && python --version \
  && pytest -m '$PYTEST_SELECT' -k 'not s3' -n 6 -q -p no:cacheprovider 2>&1 | tail -60"
EOF

printf '| Distribution | glibc | System Python | Result |\n| --- | --- | --- | --- |\n'
for image in "${IMAGES[@]}"; do
  log="$OUT/$(echo "$image" | tr '/:' '__').log"
  git ls-files -co --exclude-standard -z | tar --null -T - -c \
    | docker run --rm -i --network host -v "$UV_BIN:/usr/local/bin/uv:ro" \
        -e EBS_TEST_PG_URL -e PYTEST_SELECT="$PYTEST_SELECT" -e UV_PYTHON \
        "$image" bash -c "$INNER" >"$log" 2>&1 || true
  IFS='|' read -r _ name glibc py _ <<<"$(grep '^META|' "$log" || echo 'META|?|?|?|?')"
  result="$(grep -E '(passed|failed|error)' "$log" | grep -E ' in [0-9.]+s' | tail -1 | tr -d '=' | xargs || true)"
  printf '| %s (`%s`) | %s | %s | %s |\n' "$name" "$image" "$glibc" "$py" "${result:-setup failed, see $log}"
done
echo "logs: $OUT" >&2
