import { Deferred, Effect } from "effect";

interface AcpStartingChat {
  readonly agentId: string;
  readonly threadId: string;
}

export class AcpModelChange {
  readonly #ended = new AbortController();
  #question: Deferred.Deferred<void> | null = null;
  #questions = 0;
  #unanswered = false;

  constructor(
    readonly model: string,
    readonly modelName: string,
    readonly chat: AcpStartingChat | null,
  ) {}

  get signal(): AbortSignal {
    return this.#ended.signal;
  }

  get closedUnanswered(): boolean {
    return this.#unanswered;
  }

  closeUnanswered(): void {
    this.#unanswered = true;
  }

  end(): void {
    this.#ended.abort();
  }

  whileAsking<A, E>(ask: Effect.Effect<A, E>): Effect.Effect<A, E> {
    return Effect.suspend(() => {
      const question = Deferred.makeUnsafe<void>();
      this.#question = question;
      this.#questions += 1;
      return ask.pipe(
        Effect.ensuring(
          Effect.suspend(() => {
            if (this.#question === question) this.#question = null;
            return Deferred.succeed(question, undefined);
          }),
        ),
      );
    });
  }

  readonly deadline = Effect.fnUntraced(function* (this: AcpModelChange, durationMs: number) {
    let questionsBefore: number;
    do {
      questionsBefore = this.#questions;
      yield* Effect.sleep(durationMs);
      if (this.#question) yield* Deferred.await(this.#question);
    } while (questionsBefore !== this.#questions);
  });
}
