### Changed

- The check that a request is done, and other small background requests, now use fewer tokens with
  ChatGPT (Codex). OpenBot no longer sends the list of Codex skills with them, because they cannot use it.
- The same background requests now cost less with Claude. OpenBot no longer pays to save them in the
  Claude prompt cache, because each request is sent only once.
