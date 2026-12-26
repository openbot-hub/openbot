### Fixed

- A Gemini agent now moves to its backup model when a usage limit comes just after a background command
  ends. Before, the chat showed the limit text as a normal reply, and the agent stopped until you sent a new
  message. Now the backup continues the same request. With no backup model, the request waits and runs again
  when the limit ends.
- OpenBot now recognizes the newer Gemini texts for a used-up limit, such as "5-hour usage limit reached". On a
  joined server, the server must also have this version.
