### Fixed

- The low-memory warning in a chat ("Your message waits in the queue and starts when memory is
  free") now goes away when the waiting message starts. Before, it stayed while the agent worked,
  and after a turn that failed or was stopped, so it showed when the computer had free memory. It
  now also goes away when the message starts in a side thread, a channel or a connected chat app.
  Desktop app and web client.
