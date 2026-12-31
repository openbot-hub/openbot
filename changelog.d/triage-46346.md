### Fixed

- Let agents on Windows work again when the part of OpenBot that starts them hangs. OpenBot now
  replaces that part after about one minute. A reply that was in progress stops, and the agent then
  continues it if it can. Before, all agents stayed stuck until you restarted OpenBot.
