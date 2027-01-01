import { Effect } from "effect";
import { BACKEND_TEAM_ROLE_ID, type HostedPoolAlert } from "./hosted-pool-alert";
import { SERVER_WATCH_JOB } from "./server-watch-run";

const SILENT_AFTER_MS = 10 * 60_000;
const ALERT_REPEAT_MS = 60 * 60_000;

const CLAIM_ALERT_SQL = `UPDATE operator_runs SET alerted_at = ?1
  WHERE job = ?2 AND finished_at <= ?3 AND (alerted_at IS NULL OR alerted_at <= ?4)
  RETURNING finished_at`;

export const checkServerWatch = Effect.fn("ServerWatch.check")(function* (
  database: D1Database,
  alert: HostedPoolAlert | null,
  now: number,
) {
  if (!alert) return;
  const silent = yield* Effect.tryPromise(() =>
    database
      .prepare(CLAIM_ALERT_SQL)
      .bind(now, SERVER_WATCH_JOB, now - SILENT_AFTER_MS, now - ALERT_REPEAT_MS)
      .all<{ finished_at: number }>(),
  );
  for (const { finished_at } of silent.results) {
    const minutes = Math.floor((now - finished_at) / 60_000);
    yield* alert(
      `🔴 **Server watch silent** · last good run ${minutes} min ago · a server that is down sends no alert now · examine the core server`,
      BACKEND_TEAM_ROLE_ID,
    );
  }
});
