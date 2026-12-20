### Fixed

- Show the own models of a second Gemini account in the model picker. OpenBot now reads the model list
  of each added Gemini account again 5 seconds after its check, as it already did for the first
  account. Before, an added account kept the incomplete list that Gemini sends just after a start, so
  its entry showed only the models of the first account, and a model that only the second account has
  could not be selected. Update the server too, when your agents run on a joined server.
