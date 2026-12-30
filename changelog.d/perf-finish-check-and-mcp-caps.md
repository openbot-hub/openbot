### Changed

- Reuse warm provider sessions and enable prompt caching for background finish checks, memory reviews, and follow-up reviews to cut latency and token use.
- Split and paginate large replies from third-party MCP apps to keep chat history bounded while preserving secret redaction.
- Hide unused direct tools when a session cannot use them and shrink browser tool schemas sent to the model.
