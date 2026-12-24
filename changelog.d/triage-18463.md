### Fixed

- Agents on a local Ollama model no longer forget earlier messages with no warning. Before, Ollama silently removed older messages when a chat was larger than the context length that it loaded the model with, which is often only 4,096 tokens. OpenBot now reads the real context length from Ollama and compacts the chat in time. When the context length is too small for an agent, the chat says so and tells you to raise it in Ollama. After you raise it, send your message again. This needs Ollama 0.11 or later. On a joined server, the server must also be on the new version.
