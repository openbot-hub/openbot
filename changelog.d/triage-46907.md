### Fixed

- A browser tab in which an agent saved text with a normal button now unloads and closes when nobody uses it, if the site's answer confirms that it saved the text. Before, such a tab stayed open and used memory, also on a server that was low on memory. When OpenBot is not sure that the text was saved, the tab stays open.
