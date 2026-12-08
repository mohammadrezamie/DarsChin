#!/usr/bin/env bash
# Use the canonical Ubuntu archive when a hosted image provides an Azure or EC2 mirror.
set -euo pipefail

rewrite_mirrors() {
  sed -E 's#^([[:space:]]*)https?://(([a-z0-9-]+\.)?ec2|azure)\.archive\.ubuntu\.com/ubuntu/?([[:space:]]|$)#\1https://archive.ubuntu.com/ubuntu/\4#'
}

if [[ "${1:-}" == '--rewrite' && "$#" -eq 1 ]]; then
  rewrite_mirrors
  exit
fi
if [[ "$#" -ne 0 ]]; then
  echo 'Usage: configure-browser-apt.sh [--rewrite]' >&2
  exit 2
fi
if [[ "${GITHUB_ACTIONS:-}" != true || "${RUNNER_ENVIRONMENT:-}" != github-hosted || "${RUNNER_OS:-}" != Linux ]]; then
  echo 'This setup step only changes the disposable GitHub-hosted Linux runner.' >&2
  exit 1
fi

mirror_file=/etc/apt/apt-mirrors.txt
if [[ ! -f "$mirror_file" || -L "$mirror_file" ]]; then
  echo 'Expected a regular Ubuntu APT mirror list on the pinned runner.' >&2
  exit 1
fi
updated=$(mktemp)
trap 'rm -f -- "$updated"' EXIT
rewrite_mirrors < "$mirror_file" > "$updated"
if cmp -s "$mirror_file" "$updated"; then
  echo 'No Azure or EC2 Ubuntu archive mirror to replace.'
else
  sudo install -m 0644 "$updated" "$mirror_file"
  echo 'Using the canonical Ubuntu archive over HTTPS instead of the hosted Azure or EC2 mirror.'
fi
