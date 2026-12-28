### Fixed

- When an agent makes a webhook routine in a side thread, the thread now shows the card with the
  endpoint and the buttons for the signing secret. Before, the thread showed only the name of the
  routine, so there was no place to make the secret.
- The web client now shows the webhook routine card in the chat, as the desktop app does.
- The Routines panel of an agent on a server now shows its webhook routines when you open the panel
  before the connection to the server is ready. Before, the panel could stay at "No routines yet."
