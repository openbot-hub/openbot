### Fixed

- When a ChatGPT agent does work in a script, such as timing 12 searches, OpenBot now sees what the script printed when it
  checks if your request is done. Before, it could ask the agent again for values that you already had, and the chat then
  said "The agent stopped before the request was done" after complete work. On a joined server, the server must also be on
  the new version.
