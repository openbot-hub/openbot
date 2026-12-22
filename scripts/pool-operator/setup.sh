#!/bin/bash
set -euo pipefail
umask 022

readonly REPOSITORY=https://github.com/openbot-hub/openbot.git
readonly NODE_VERSION=24.24.0
readonly NODE_SHA256=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17
readonly BUN_VERSION=1.4.2
readonly BUN_SHA256=c678040f14fe0440eb839d37cbd0ce4c051a32da72806ac97de6a6aab6bf728f
readonly STATE=/var/lib/openbot-pool-operator
readonly TOOLS=/opt/openbot-pool-operator

as_operator() {
  runuser -u pool-operator -- env HOME="$STATE" PATH="$TOOLS/bin:/usr/bin:/bin" "$@"
}

install_packages() {
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -qy ca-certificates curl git jq openssh-client ufw unattended-upgrades unzip xz-utils
  cat >/etc/apt/apt.conf.d/52openbot-pool-operator <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "false";
CONF
  install -d /etc/needrestart/conf.d
  cat >/etc/needrestart/conf.d/50-openbot-pool-operator.conf <<'CONF'
$nrconf{override_rc}{qr(^openbot-pool-moves)} = 0;
CONF
}

protect_machine() {
  if ! grep -qE '^(ssh-|ecdsa-|sk-)' /root/.ssh/authorized_keys; then
    echo "Root has no SSH key. Add one before the password sign-in goes off." >&2
    exit 1
  fi
  cat >/etc/ssh/sshd_config.d/00-openbot-pool-operator.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
CONF
  install -d -m 0755 /run/sshd
  sshd -t
  systemctl try-reload-or-restart ssh
  ufw default deny incoming
  ufw default allow outgoing
  ufw allow OpenSSH
  ufw --force enable
}

install_tools() {
  local work
  work=$(mktemp -d)
  install -d "$TOOLS/bin"
  curl -fsSL -o "$work/node.tar.xz" "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz"
  echo "$NODE_SHA256  $work/node.tar.xz" | sha256sum --check --quiet
  tar -xJf "$work/node.tar.xz" -C "$work" --no-same-owner
  install -m 0755 "$work/node-v$NODE_VERSION-linux-x64/bin/node" "$TOOLS/bin/node"
  curl -fsSL -o "$work/bun.zip" \
    "https://github.com/oven-sh/bun/releases/download/bun-v$BUN_VERSION/bun-linux-x64-baseline.zip"
  echo "$BUN_SHA256  $work/bun.zip" | sha256sum --check --quiet
  unzip -q "$work/bun.zip" -d "$work"
  install -m 0755 "$work/bun-linux-x64-baseline/bun" "$TOOLS/bin/bun"
  ln -sfn bun "$TOOLS/bin/bunx"
  rm -rf "$work"
}

install_operator() {
  id pool-operator >/dev/null 2>&1 ||
    useradd --system --user-group --home-dir "$STATE" --shell /usr/sbin/nologin pool-operator
  install -d -m 0700 -o pool-operator -g pool-operator "$STATE" "$STATE/.ssh"
  [ -f "$STATE/.ssh/id_ed25519" ] ||
    as_operator ssh-keygen -q -t ed25519 -N "" -C pool-operator -f "$STATE/.ssh/id_ed25519"
  [ -d "$STATE/checkout/.git" ] || as_operator git clone --quiet --depth 1 "$REPOSITORY" "$STATE/checkout"
}

install_units() {
  local unit
  for unit in openbot-pool-moves.service openbot-pool-moves.timer; do
    install -m 0644 "$STATE/checkout/scripts/pool-operator/$unit" "/etc/systemd/system/$unit"
  done
  systemctl daemon-reload
}

main() {
  [ "$(id -u)" = 0 ] || { echo "Run this script as root." >&2; exit 1; }
  install_packages
  protect_machine
  install_tools
  install_operator
  install_units
  echo "The public key of the pool operator:"
  cat "$STATE/.ssh/id_ed25519.pub"
}

main
