CREATE TABLE operator_runs (
  job TEXT PRIMARY KEY,
  finished_at INTEGER NOT NULL,
  alerted_at INTEGER
);
