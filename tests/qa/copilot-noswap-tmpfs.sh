#!/usr/bin/env bash
set -euo pipefail
case "${1:-}" in
  prepare)
    root="$(mktemp -d /dev/shm/standboard-copilot-noswap-XXXXXXXX)"
    if ! sudo --non-interactive mount -t tmpfs -o "size=64m,mode=0700,uid=$(id -u),gid=$(id -g),noswap,nodev,nosuid,noexec" tmpfs "$root"; then
      rmdir -- "$root"
      echo 'NOT_EVALUATED: swap-disabled temporary Copilot storage cannot be mounted.'
      exit 1
    fi
    printf 'COPILOT_QA_RAM_ROOT=%s\n' "$root" >> "$GITHUB_ENV"
    ;;
  cleanup)
    root="$COPILOT_QA_RAM_ROOT"
    [[ "$root" =~ ^/dev/shm/standboard-copilot-noswap-[[:alnum:]]+$ ]]
    sudo --non-interactive umount -- "$root"
    rmdir -- "$root"
    ;;
  *) exit 2 ;;
esac
