### Added

- See the work that agents give to each other in one card in the chat, in channels and in the chat with
  one agent. The card shows the picture of each agent, what it does now and how many tasks are done.
  Select a task to open it. When you scroll away from the card, a bar at the top of the chat shows the
  progress and takes you back.

### Changed

- The agent that gives out a task now takes care of it. It answers the questions of the other
  agents and decides what to do when a task stops. You get a question, also one in a card, only when that
  agent does not know the answer. Approvals, payments and passwords always come to you.
- After the number of handoffs in Channel settings, the lead agent now looks at the work and can
  continue. Before, all work stopped until you selected **Continue**. The work still stops and waits for
  you after 64 handoffs.
- Show stopped tasks that need you in the same card, where you can continue, reassign or cancel them, or
  select **Continue all**. Before, each stopped task had its own row above the message box.
- Remove the list of waiting work above the message box. The card shows the same work. To stop a task,
  open it from the card and select **Stop**.

### Fixed

- Keep a channel usable when it has hundreds of stopped tasks. Before, the last rows showed after
  many seconds, and the window could stop while the rows went away or during **Continue all**.
