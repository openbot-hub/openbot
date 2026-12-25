### Fixed

- An agent on a second ChatGPT account no longer stops again and again on a model that the plan of the
  account does not include, such as GPT-6.1-Sol. The model picker and the backup models no longer
  offer such a model for that account, the account pool uses an account that has it, and an agent that
  moves to the account changes to a model that the account has. Before, OpenBot showed the models of the
  first account for each account. On a joined server, the server must also be on this version.
