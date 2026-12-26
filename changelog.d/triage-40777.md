### Fixed

- A local script that wakes an agent waiting in its main chat now starts one turn, in that chat.
  Before, it also started a second turn in the thread of the routine, which used about twice the
  tokens, and the main chat could show the finished run as "Queued". A joined server must also be on
  the new version.
- When you wait for an event and the agent closes the wait, the chat now shows the answer. Before, a
  routine that reports only some results, such as failures, could hide it.
