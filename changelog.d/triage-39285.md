### Fixed

- Agents can read long saved JSON from a shared table in parts. Before, a part that started with a
  bracket and ended in the middle came back as `[redacted-unscanned]`, although it held no secret, and
  a routine could stop. Secrets in these parts stay hidden. For agents on a server, the server must
  also be on the new version.
