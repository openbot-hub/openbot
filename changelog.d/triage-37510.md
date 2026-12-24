### Fixed

- Agents no longer get stuck when a web page asks an OK or Cancel question by itself, for example "Stay signed in?". The agent now sees the question at once and can answer it. Before, its browser calls timed out and said that a script on the page keeps running. On a joined server, the server must also be on the new version.
