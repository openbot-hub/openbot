### Fixed

- When an endpoint refuses a PDF or another file with "Unsupported content part type 'file'", the chat of an OpenCode agent now says that the model cannot read the file, and what to do: send the message without the file, choose a model that can read files, or clear Images or PDF at Accepts for a custom provider model. Before, the chat showed the technical text and told you to use a new thread, which did not help. On a joined server, the server must also be on the new version.
