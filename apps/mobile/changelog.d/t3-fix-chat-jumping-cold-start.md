### Fixed

- A chat opens with its messages on the screen. The messages come in together with the chat, at the correct
  place, also after the app was closed for a long time. There is no empty chat, no flash and no jump.
- An unread chat opens directly at the first new message.
- A long thread no longer moves down a moment after it opens.
- New messages that arrive while a chat opens appear below. The chat moves at most with one smooth scroll.
- On Android, a message that you send goes to its place with one smooth scroll. It no longer goes too far and
  back, and in long chats it no longer jumps there without motion.
- A message that you send after a pause no longer moves down when the time divider appears above it.
- The chat no longer moves when the last older messages load.
- A chat no longer moves for a moment when an agent starts to reply, and a long reply no longer leaves a gap
  above "Responding…".
- On iPhone, a chat no longer stops following new messages when you did not scroll.
- On iPhone, a chat that gets new messages while it opens no longer stops too far down, with your last message
  behind the header.
- An opened routine run in the chat stays open after you scroll away and come back.

### Changed

- After a connection, the app loads the new messages of your unread and recently changed chats in the background,
  so they are ready when you open the chat. It loads a small number of chats, one at a time.
- Grouped routine runs, agent messages and routine details in a chat all open and close with the same smooth
  motion.
