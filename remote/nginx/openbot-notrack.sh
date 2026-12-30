#!/bin/sh
set -eu

if ! iptables -t nat -S 2>/dev/null | grep -qE '127\.0\.0\.0/8.*-j (DNAT|REDIRECT|MASQUERADE)'; then
  iptables -t raw -C PREROUTING -i lo -j NOTRACK 2>/dev/null || iptables -t raw -I PREROUTING -i lo -j NOTRACK
  iptables -t raw -C OUTPUT -o lo -j NOTRACK 2>/dev/null || iptables -t raw -I OUTPUT -o lo -j NOTRACK
fi

IF=$(ip route show default | awk '{print $5; exit}')
PUBIP=$(ip -4 -o addr show dev "$IF" | awk '{print $4}' | cut -d/ -f1 | head -1)

if [ -n "$IF" ] && [ -n "$PUBIP" ]; then
  add_notrack() {
    proto="$1"
    port="$2"
    if iptables -S ufw-user-input 2>/dev/null | grep -qE -- "-p ${proto} -m ${proto} --dport ${port} -j ACCEPT"; then
      iptables -t raw -C PREROUTING -i "$IF" -d "$PUBIP" -p "$proto" --dport "$port" -j NOTRACK 2>/dev/null || \
        iptables -t raw -I PREROUTING -i "$IF" -d "$PUBIP" -p "$proto" --dport "$port" -j NOTRACK
      iptables -t raw -C OUTPUT -o "$IF" -s "$PUBIP" -p "$proto" --sport "$port" -j NOTRACK 2>/dev/null || \
        iptables -t raw -I OUTPUT -o "$IF" -s "$PUBIP" -p "$proto" --sport "$port" -j NOTRACK
    fi
  }
  add_notrack tcp 443
  add_notrack tcp 5349
  add_notrack tcp 3478
  add_notrack udp 3478
fi

if ! iptables -S ufw-user-input 2>/dev/null | grep -qE ' -j (DROP|REJECT)'; then
  iptables -C INPUT -m conntrack --ctstate UNTRACKED -j ACCEPT 2>/dev/null || \
    iptables -I INPUT 1 -m conntrack --ctstate UNTRACKED -j ACCEPT
fi
if ! iptables -S ufw-user-output 2>/dev/null | grep -qE ' -j (DROP|REJECT)'; then
  iptables -C OUTPUT -m conntrack --ctstate UNTRACKED -j ACCEPT 2>/dev/null || \
    iptables -I OUTPUT 1 -m conntrack --ctstate UNTRACKED -j ACCEPT
fi
