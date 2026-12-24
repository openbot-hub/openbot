const TRY_DELAYS_MS: readonly number[] = [30_000, 60_000, 2 * 60_000, 5 * 60_000, 15 * 60_000];

interface SignInRefusal {
  rounds: number;
  refusedAt: number;
  mayTry: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  readonly noticedThreads: Set<string>;
}

export class SignInRefusals {
  readonly #wake: (account: string) => void;
  readonly #refusals = new Map<string, SignInRefusal>();

  constructor(wake: (account: string) => void) {
    this.#wake = wake;
  }

  refused(account: string, turnStartedAt: number): void {
    const current = this.#refusals.get(account);
    if (current && turnStartedAt < current.refusedAt) return;
    const refusal = current ?? {
      rounds: 0,
      refusedAt: 0,
      mayTry: false,
      timer: null,
      noticedThreads: new Set<string>(),
    };
    refusal.rounds += 1;
    refusal.refusedAt = Date.now();
    this.#refusals.set(account, refusal);
    this.#armTry(account, refusal);
  }

  holds(account: string): boolean {
    return this.#refusals.get(account)?.mayTry === false;
  }

  isOpen(accountPrefix: string): boolean {
    return [...this.#refusals.keys()].some((account) => account.startsWith(accountPrefix));
  }

  refusedAgain(account: string): boolean {
    return (this.#refusals.get(account)?.rounds ?? 0) > 1;
  }

  allowTry(account: string): void {
    const refusal = this.#refusals.get(account);
    if (refusal) refusal.mayTry = true;
  }

  tryStarted(account: string): void {
    const refusal = this.#refusals.get(account);
    if (refusal) this.#armTry(account, refusal);
  }

  takeNotice(account: string, threadId: string): boolean {
    const noticed = this.#refusals.get(account)?.noticedThreads;
    if (!noticed || noticed.has(threadId)) return false;
    noticed.add(threadId);
    return true;
  }

  served(account: string, turnStartedAt: number): void {
    const refusal = this.#refusals.get(account);
    if (refusal && turnStartedAt >= refusal.refusedAt) this.end(account);
  }

  end(account: string): void {
    const refusal = this.#refusals.get(account);
    if (!refusal) return;
    if (refusal.timer) clearTimeout(refusal.timer);
    this.#refusals.delete(account);
    this.#wake(account);
  }

  dispose(): void {
    for (const { timer } of this.#refusals.values()) if (timer) clearTimeout(timer);
    this.#refusals.clear();
  }

  #armTry(account: string, refusal: SignInRefusal): void {
    refusal.mayTry = false;
    if (refusal.timer) clearTimeout(refusal.timer);
    refusal.timer = setTimeout(
      () => {
        refusal.timer = null;
        refusal.mayTry = true;
        this.#wake(account);
      },
      TRY_DELAYS_MS[Math.min(refusal.rounds, TRY_DELAYS_MS.length) - 1],
    );
    refusal.timer.unref?.();
  }
}
