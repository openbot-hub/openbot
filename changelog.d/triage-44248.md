### Fixed

- Show "No answer yet" with **Stop** when Grok sends nothing for 5 minutes while the chat shows "Compacting
  context". **Retry** shows too when the agent did no work yet. Before, the chat could wait about 40 minutes
  with no explanation. On a joined server, the server must also be on the new version.
- Show "No answer yet" each time you open a chat whose agent sends nothing. Before, the notice was often
  missing when you came back to the chat from another chat. This applies to all providers.
