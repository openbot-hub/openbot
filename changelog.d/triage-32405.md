### Fixed

- Channels: Stop and Cancel free an agent again when OpenBot could not save the end of its task, for example because the database was locked. Before, the agent stayed busy in that channel, and its next tasks waited until you restarted OpenBot. A joined server must also be on this version.
