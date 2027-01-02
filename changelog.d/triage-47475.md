### Fixed

- Keep finished messages marked as finished after a restart when their turn reached a usage limit, failed
  or was stopped. Before, agents that read the chat history could see finished work as failed, and a bug
  report could list failed replies that did not fail.
