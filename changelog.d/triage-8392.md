### Fixed

- A routine run and its workflow step now show "failed" when a custom ACP agent, such as GitHub
  Copilot or Hermes Agent, answers only with a notice that the model did not run: the prompt and the
  tools are larger than the model's context, or the provider's automated check refused the content.
  Before, the run showed "succeeded" and the notice was its result. A chat turn with such an answer
  also shows the notice as an error.
