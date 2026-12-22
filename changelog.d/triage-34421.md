### Fixed

- When you share Chrome tabs through the OpenBot extension and its connection drops for a short time,
  the agent now waits and continues in your Chrome. Before, the shared tabs disappeared at once and
  the agent could not find them. After a longer drop, the agent knows that the connection dropped,
  and a message that you send before the tabs are back can still use them. A server must also be on
  this version.
