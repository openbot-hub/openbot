### Changed

- Split and paginate large replies from non-OAuth HTTP and local stdio MCP apps across Claude, Pi, Codex, and ACP providers to keep chat history small and preserve secret redaction.
- Move Claude dynamic environment sections out of the cached system prompt so prompt cache reuse stays stable across turns.
