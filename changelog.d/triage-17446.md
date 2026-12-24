### Fixed

- When an agent has nothing to say to your message, such as "thanks" or 👍, the chat no longer shows "ended the turn with no answer" and does not move to a backup model. OpenBot asks the agent once more: it answers, or the turn ends quietly. The error still shows when the agent gives no answer again. This also applies in voice conversations and in the phone app. On a joined server, the server must also be on the new version.
- In a voice conversation, OpenBot also reads the answer aloud when the agent answers only at the second try, or after a move to a backup model. Before, the answer showed only in the chat.
