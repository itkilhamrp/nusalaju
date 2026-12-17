#!/usr/bin/env bash
# Copyright (C) 2026 Nusalaju Contributors
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Safe upgrade script for Nusalaju on AlmaLinux 9.9 (Podman Quadlet).
#
# Mode penggunaan:
#   1. Otomatis (tanpa argumen, deteksi repo dari Quadlet aktif & tarik :latest):
#      sudo ./update-from-release.sh
#
#   2. Otomatis versi terbaru (:latest) dengan menyebut repositori:
#      sudo ./update-from-release.sh owner/repo
#      sudo ./update-from-release.sh latest owner/repo
#
#   3. Otomatis ambil tag SemVer terbaru dari GitHub Releases API (pinned otomatis):
#      sudo ./update-from-release.sh --resolve-latest owner/repo
#
#   4. Versi tertentu (pinned SemVer):
#      sudo ./update-from-release.sh v1.0.25 owner/repo
#
#   5. Offline dari arsip .oci.tar.gz + .sha256:
#      sudo ./update-from-release.sh --offline /path/to/nusalaju-v1.0.25.oci.tar.gz

set -euo pipefail

SERVICE_NAME="nusalaju"
QUADLET_FILE="/etc/containers/systemd/${SERVICE_NAME}.container"
LEGACY_QUADLET_FILE="/etc/containers/systemd/transport-reservation.container"
ENV_FILE="/etc/nusalaju/app.env"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"

usage() {
  cat >&2 <<EOF
Penggunaan:
  $0                                             # Auto-deteksi repo dari Quadlet & tarik :latest
  $0 <owner/repo>                                # Tarik versi terbaru (:latest) dari GHCR
  $0 latest <owner/repo>                         # Tarik versi terbaru (:latest) dari GHCR
  $0 --resolve-latest <owner/repo>               # Cari tag rilis terbaru via GitHub API & kunci versi
  $0 <vX.Y.Z> <owner/repo>                       # Tarik & kunci ke versi tertentu (contoh: v1.0.25)
  $0 --offline /path/to/nusalaju-v1.0.25.oci.tar.gz # Muat image dari file arsip offline
EOF
}

if [[ "${EUID}" -ne 0 ]]; then
  echo "ERROR: Jalankan skrip ini sebagai root (sudo)." >&2
  exit 1
fi

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

if [[ ! -f "${QUADLET_FILE}" ]]; then
  echo "ERROR: File Quadlet tidak ditemukan: ${QUADLET_FILE}" >&2
  if [[ -f "${LEGACY_QUADLET_FILE}" ]]; then
    echo "INFO: Terdeteksi unit lama ${LEGACY_QUADLET_FILE}. Ikuti panduan migrasi layanan ke 'nusalaju' di docs/UPDATING.md." >&2
  fi
  exit 1
fi

MODE="online"
VERSION="latest"
REPO=""
TARBALL=""

if [[ $# -eq 0 ]]; then
  # Mode 1: Auto-detect owner/repo from current Quadlet file and pull :latest
  CURRENT_IMAGE="$(awk -F= '/^Image=/ {print $2; exit}' "${QUADLET_FILE}" | tr -d '[:space:]')"
  if [[ "${CURRENT_IMAGE}" =~ ^ghcr\.io/([^/:]+/[^/:]+)(:[^[:space:]]+)?$ ]]; then
    REPO="${BASH_REMATCH[1]}"
    VERSION="latest"
    echo "Repositori terdeteksi otomatis dari Quadlet: ${REPO} (tag: :latest)"
  else
    echo "ERROR: Tidak bisa mendeteksi ghcr.io/<owner>/<repo> dari ${QUADLET_FILE} (Image=${CURRENT_IMAGE})." >&2
    usage
    exit 1
  fi
elif [[ "${1}" == "--offline" ]]; then
  MODE="offline"
  TARBALL="${2:-}"
  if [[ -z "${TARBALL}" || ! -f "${TARBALL}" ]]; then
    echo "ERROR: File arsip offline tidak ditemukan." >&2
    usage
    exit 1
  fi
elif [[ "${1}" == "--resolve-latest" ]]; then
  REPO="${2:-}"
  if [[ -z "${REPO}" || ! "${REPO}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
    echo "ERROR: Format repositori tidak valid. Contoh: owner/repo" >&2
    usage
    exit 1
  fi
  echo "Mencari tag rilis terbaru dari GitHub API untuk ${REPO}..."
  API_URL="https://api.github.com/repos/${REPO}/releases/latest"
  TAG_LINE="$(curl -fsSL -H 'Accept: application/vnd.github+json' "${API_URL}" | grep -m1 '"tag_name"' || true)"
  VERSION="$(echo "${TAG_LINE}" | sed -E 's/.*"tag_name"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/')"
  if [[ -z "${VERSION}" || ! "${VERSION}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.]+)?$ ]]; then
    echo "ERROR: Gagal membaca tag rilis terbaru dari ${API_URL}." >&2
    exit 1
  fi
  echo "Tag rilis terbaru ditemukan: ${VERSION}"
elif [[ $# -eq 1 && "${1}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  # Mode 2a: Single argument owner/repo -> defaults to :latest
  REPO="${1}"
  VERSION="latest"
elif [[ $# -eq 2 ]]; then
  # Mode 2b or Mode 4: <version|latest> <owner/repo>
  VERSION="${1}"
  REPO="${2}"
  if [[ ! "${REPO}" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
    echo "ERROR: Format repositori tidak valid: ${REPO}. Gunakan format owner/repo." >&2
    usage
    exit 1
  fi
  if [[ "${VERSION}" != "latest" && ! "${VERSION}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+([-.][0-9A-Za-z.]+)?$ ]]; then
    echo "ERROR: Tag versi tidak valid: ${VERSION}. Gunakan 'latest' atau SemVer seperti 'v1.0.25'." >&2
    usage
    exit 1
  fi
else
  usage
  exit 1
fi

BACKUP_QUADLET="${QUADLET_FILE}.bak.$(date +%Y%m%d%H%M%S)"
cp -a "${QUADLET_FILE}" "${BACKUP_QUADLET}"
echo "Backup Quadlet tersimpan di: ${BACKUP_QUADLET}"

if [[ -f "${ENV_FILE}" ]]; then
  cp -a "${ENV_FILE}" "${ENV_FILE}.bak.$(date +%Y%m%d%H%M%S)"
fi

if [[ "${MODE}" == "offline" ]]; then
  SHA_FILE="${TARBALL}.sha256"
  if [[ -f "${SHA_FILE}" ]]; then
    echo "Memverifikasi checksum SHA-256..."
    (cd "$(dirname "${TARBALL}")" && sha256sum -c "$(basename "${SHA_FILE}")")
  else
    echo "PERINGATAN: File checksum ${SHA_FILE} tidak ditemukan, melewati verifikasi."
  fi
  echo "Memuat image OCI ke Podman..."
  LOADED_OUT="$(podman load -i "${TARBALL}")"
  echo "${LOADED_OUT}"
  NEW_IMAGE="$(echo "${LOADED_OUT}" | awk '/Loaded image:/ {print $3}' | tail -n1)"
  if [[ -z "${NEW_IMAGE}" ]]; then
    echo "ERROR: Gagal mendeteksi nama image hasil podman load." >&2
    exit 1
  fi
else
  LOWER_REPO="$(echo "${REPO}" | tr '[:upper:]' '[:lower:]')"
  NEW_IMAGE="ghcr.io/${LOWER_REPO}:${VERSION}"
  echo "Menarik image ${NEW_IMAGE}..."
  podman pull "${NEW_IMAGE}"
fi

echo "Memperbarui Image= pada ${QUADLET_FILE} -> ${NEW_IMAGE}"
sed -i "s|^Image=.*|Image=${NEW_IMAGE}|" "${QUADLET_FILE}"

echo "Reload systemd daemon & restart ${SERVICE_NAME}..."
systemctl daemon-reload
systemctl restart "${SERVICE_NAME}"

echo "Menunggu health check ${HEALTH_URL}..."
OK=0
for _ in $(seq 1 30); do
  if curl -fsS "${HEALTH_URL}" >/dev/null 2>&1; then
    OK=1
    break
  fi
  sleep 2
done

if [[ "${OK}" -ne 1 ]]; then
  echo "ERROR: Health check gagal setelah upgrade! Melakukan rollback ke ${BACKUP_QUADLET}..." >&2
  cp -a "${BACKUP_QUADLET}" "${QUADLET_FILE}"
  systemctl daemon-reload
  systemctl restart "${SERVICE_NAME}"
  exit 1
fi

echo "Upgrade selesai! Versi aktif:"
curl -fsS "${HEALTH_URL}"
echo ""
