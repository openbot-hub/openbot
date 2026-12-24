### Fixed

- Agents on Pi can use app tools that need structured values, such as creating a Notion page in a database or a
  Gmail filter, also when the model writes the value as text. Before, each such call failed. On a joined server,
  the server must also be on the new version.
