### Fixed

- Keep ChatGPT and Gemini in the usage list when they cannot connect to their service. Before, the entry went away,
  and that looked like a used-up limit. Now it says that there is no connection. **Refresh usage** connects the
  provider again, and the percentages come back. On a joined server, the server must also have this version (#33904).
