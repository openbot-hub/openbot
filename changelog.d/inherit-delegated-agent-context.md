### Added

- A task that an agent gives to another model can use the connected apps of that agent. Before, the
  other model had no connected apps. The access and approval settings of the agent also apply to the
  other model. If the agent asks before it uses an app, a ChatGPT model asks in the chat of the agent
  before each change. The question names the model and the app, and shows what the model will do, such
  as the title and text of a new note. A model that cannot ask gets no apps and tells the agent. An
  agent on a joined server needs the new version on that server.

### Changed

- When a ChatGPT agent asks to use an app, the question names the agent and the app, and shows what
  the agent will do. Before, it showed technical text such as `run tool "create_note"`.

### Fixed

- The question of an agent that wants to use an app is in the language of OpenBot, not only its
  answers.
