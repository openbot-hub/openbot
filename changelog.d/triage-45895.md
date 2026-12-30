### Fixed

- Classic response style with Gemini: when you send a message while the agent is still writing its previous step, the chat now shows the agent's reply under your message. Before, it could show the text of the previous step, and the reply stayed in the closed steps. When the previous step was the finished answer to your first request, that answer also stays in the chat, in both response styles. On a joined server, update the server too.
