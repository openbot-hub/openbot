### Fixed

- Offer Low, Medium and High for a custom provider on the OpenAI API or Azure OpenAI when
  **Efforts** is on **Default**. The list also had Minimal, which models such as GPT-6.2 Sol refuse, so
  each request of the agent failed. To use Extra high, Max or None, select them under **Efforts** in
  Server settings → Providers. An agent that is saved on an effort that is not in the list now uses the
  default effort of the model. On a joined server, the server must also be on this version.
- Show how to correct the **Efforts** setting when the OpenAI API refuses an effort. The chat showed only
  the raw error.
