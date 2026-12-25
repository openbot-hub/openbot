### Fixed

- An agent on DeepSeek, or on another provider that runs on Pi, can reply and change its provider when
  one of its settings is very long, such as the GitHub sign-in for git. Before, each reply failed, and
  the change stopped with "Invalid regular expression".
