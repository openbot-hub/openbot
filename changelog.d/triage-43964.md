### Fixed

- A Gemini agent can now finish a task in which it opens many images. OpenBot now installs Gemini CLI 1.6.2, which
  accepts more images in one chat and replaces the oldest ones with their file paths when the chat gets too large.
  Before, the task stopped with "This chat became too large to send to the model", also after OpenBot continued it in a
  new session. OpenBot updates the Gemini CLI that it installed by itself. If you installed the CLI yourself, update it.
- When Google cuts off a Gemini request because it is too large, OpenBot now continues the task one time in a new
  session. This also works when you use Gemini with an API key. Before, the task stopped with an error such as "Invalid
  JSON payload received". On a joined server, the server must also have this version.
