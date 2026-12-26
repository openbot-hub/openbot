### Fixed

- A Claude agent no longer continues again and again after it finished its work, when a step of its plan could not be added. This occurred, for example, when you stopped the agent while it made its plan. OpenBot kept the step as open, the agent could not close it, and OpenBot continued the agent up to 30 times. Now a step is in the plan only after Claude adds it. On a joined server, the server must also be on this version.
