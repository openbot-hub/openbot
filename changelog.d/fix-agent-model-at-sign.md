### Fixed

- Keep an agent model id that contains `@`, such as an LM Studio quantization id (`model@q5_k_xl`),
  when the app starts. Before, OpenBot rejected the stored id, reset the agent model to empty and
  sent `agents.repaired`.
