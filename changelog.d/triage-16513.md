### Fixed

- A custom agent that accepts only stdio MCP servers, such as the Doubao CLI, can now chat, and it can use OpenBot's tools and your MCP servers. Before, each message failed with "Only stdio MCP servers are supported." The first message can take up to a minute longer while OpenBot downloads a component that it needs. On a joined server, the server must also be on the new version.
