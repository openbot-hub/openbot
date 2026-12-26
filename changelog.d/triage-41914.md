### Fixed

- A thread no longer stays on "Thinking" when its agent's program stops during a run and OpenBot cannot save the end of
  the run at once, for example because the disk is busy. Before, the thread stayed active until you clicked **Stop
  agent**, and a model change and new messages waited for it. Now OpenBot tries again by itself until the end is saved.
  On a joined server, the server must also run this version.
