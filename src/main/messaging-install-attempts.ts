import type { RelayedPlatform } from "./relayed-messaging-installs";

export interface MessagingInstallAttempt {
  readonly platform: RelayedPlatform;
  readonly serverId: string | null;
  readonly nonce: string;
}

const placeOf = (platform: RelayedPlatform, serverId: string | null) => `${platform}:${serverId ?? ""}`;

export class MessagingInstallAttempts {
  readonly #newest = new Map<string, MessagingInstallAttempt>();
  readonly #delivered = new WeakSet<MessagingInstallAttempt>();

  opened(platform: RelayedPlatform, nonce: string, serverId: string | null): void {
    this.#newest.set(placeOf(platform, serverId), { platform, serverId, nonce });
  }

  firstDelivery(platform: RelayedPlatform, nonce: string): MessagingInstallAttempt | null {
    for (const attempt of this.#newest.values()) {
      if (attempt.platform !== platform || attempt.nonce !== nonce) continue;
      if (this.#delivered.has(attempt)) return null;
      this.#delivered.add(attempt);
      return attempt;
    }
    return null;
  }

  isNewest(attempt: MessagingInstallAttempt): boolean {
    return this.#newest.get(placeOf(attempt.platform, attempt.serverId)) === attempt;
  }
}
