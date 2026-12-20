### Fixed

- Start a Gemini (Antigravity) message or routine after an idle period when Gemini needs some seconds
  to load its models. Before, OpenBot tried again only once, immediately, so the message often failed
  with "Gemini could not load its models. Send your message again." Now OpenBot waits 5 seconds and
  then 15 seconds before it tries again. Update the server too, when your agent runs on a joined
  server.
