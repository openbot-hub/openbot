### Changed

- Reduce system prompt, tool catalog, and per-turn framing token usage while improving tool search recall, synonym matching, and plain-language guidance for casual users.
- Cap and compact oversized tool outputs and external MCP server instructions and responses, with secret redaction before truncation.
- Speed up multi-server startup and routine background checks by parallelizing MCP relays, skipping unchanged per-turn model RPCs, and using warm light models and deterministic fast-paths for channel routing, workflows, and thread titles.
