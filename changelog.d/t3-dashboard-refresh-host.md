### Changed

- An agent now gives each new Dashboard card an update command, so a refresh can read the source again. When there is no live source, the agent saves the values in a file in its workspace and reads that file. When an agent changes a card that has no command, OpenBot tells it to add one. The command is small and does not call a model, so an update uses no tokens. When an update needs a model, the agent makes a routine that writes the file in the background, and the card reads that file.
- A server can now refresh one Dashboard card and send dates and units for the small chart on a number card. Update a joined server so that the desktop and phone apps can use these features.
