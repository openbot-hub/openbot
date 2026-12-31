import type { OpenBotDatabase } from "../openbot-database";

const OUTSIDE_WORK_AGGREGATE = "outside-work";

export type OutsideWorkSubject = "routine" | "routine-run";

export class OutsideWorkMarks {
  readonly #database: OpenBotDatabase;

  constructor(database: OpenBotDatabase) {
    this.#database = database;
  }

  mark(subject: OutsideWorkSubject, id: string): void {
    const aggregateId = `${subject}:${id}`;
    this.#database.dispatch(
      `${OUTSIDE_WORK_AGGREGATE}:${aggregateId}`,
      [
        {
          aggregateType: OUTSIDE_WORK_AGGREGATE,
          aggregateId,
          eventType: "outside-work.marked",
          payload: { subject, id },
        },
      ],
      () => null,
    );
  }

  has(subject: OutsideWorkSubject, id: string): boolean {
    return this.#database.hasAggregateEvents(OUTSIDE_WORK_AGGREGATE, `${subject}:${id}`);
  }
}
