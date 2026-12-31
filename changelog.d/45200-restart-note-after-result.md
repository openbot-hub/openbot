### Fixed

- When OpenBot or its provider restarts just after a teammate sent its result, the agent that asked is now told to read
  that message first. Before, it could be told that the teammate did not answer, and could ask for finished work again.
