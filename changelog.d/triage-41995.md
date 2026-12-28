### Fixed

- When OpenBot refuses a Dashboard page because it would hide a part of it, the agent now gets the exact place and the
  cause: a saved password, PIN or key, a secret name such as `token`, or a list that is not valid JSON. Before, when a
  number in a list contained a saved value, the error gave the start of the list, so the agent could not find the text
  that stopped the save and the page kept its old content.
