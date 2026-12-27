### Fixed

- On Windows, agents no longer read a slow app start as a failed one. When Windows takes more than 15 seconds,
  the agent now learns that the app can be open already, and looks at the open windows before it starts the app
  again. Before, it could open the same app twice. The computer that the agent controls must be on the new
  version.
