### Fixed

- Steer and Stop now act on the work that the chat shows when Claude continues its own work while a
  routine or an awaited event runs in the same chat. Before, Steer did nothing and the message stayed
  in the queue, and Stop ended the routine and not Claude's work. **If you use a joined server, update the server too.**
