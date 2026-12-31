### Fixed

- A subagent of an agent with Full access can now read files outside the workspace with every provider, for example
  Gemini. Before, OpenBot refused the read without a message.
- A subagent that ends without an answer now shows as failed. Before, it showed as done with an empty result, and the
  agent could take that as "nothing found".
