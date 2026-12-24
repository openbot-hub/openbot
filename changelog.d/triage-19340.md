### Fixed

- On Windows, git now keeps working for a Claude agent with the GitHub connection when a program that
  the agent runs, such as a Python test, restores its environment. Before, each git command of that
  program then stopped with "missing config value GIT_CONFIG_VALUE_0".
