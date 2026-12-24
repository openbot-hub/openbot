### Changed

- An agent no longer stops when you do not answer its question. After 10 minutes it chooses the best
  option, tells you what it assumed, and continues. The question stays open: if you answer later, the
  agent changes the work to match. It never assumes an approval, a payment, a deletion, a message to a
  person, access or a secret. If the provider ends the question sooner, as Antigravity does, the agent
  waits for your answer as before. On a joined server, the server must also be on the new version.
- A confirm card or an email card that you do not answer in 10 minutes no longer stops the agent's
  other messages and routines. The agent does not do the action without your answer. The card stays
  open, and your answer goes to the agent as a new message. Before, a ChatGPT or Claude agent waited
  for the answer, sometimes for hours.
- An open confirm card stays open when the agent shows another card or question in the same chat, and
  you see it again after you answer the newer one. It still closes when you write a new message in that
  chat, or when the agent shows the same card again. An email card closes when a newer card shows, so
  you cannot send an old version by mistake.
