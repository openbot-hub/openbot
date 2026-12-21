### Fixed

- After you enter a one-time code in a sign-in request, the agent now knows that the code was
  entered. Before, when the site stayed on the same page, OpenBot removed the code from the field
  and the agent saw an empty field, so it could ask you to type the code in the chat. Now the agent
  checks the page and, if the code was wrong or expired, asks for a new code in a new secure request.
  On a joined server, the server must also be on the new version.
