### Fixed

- Gemini agents on macOS and Linux no longer lose OpenBot's tools, such as tasks for other agents in a channel, when a
  chat or a routine opens again after a pause. Before, the call failed with "tool tool_call is not enabled for server
  openbot", and the run could still end as done. Each open Gemini chat has its own process again, as before 0.98.0, so
  Gemini uses more memory when many chats are open: about 100 MB for each chat. On a joined server, the server must also
  be on the new version.
