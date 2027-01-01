export const SERVER_WATCH_JOB = "server-watch";

export function serverWatchRunSql(finishedAt: number): string {
  return `INSERT INTO operator_runs(job, finished_at) VALUES ('${SERVER_WATCH_JOB}', ${Math.trunc(finishedAt)})
    ON CONFLICT(job) DO UPDATE SET finished_at = excluded.finished_at, alerted_at = NULL`;
}
