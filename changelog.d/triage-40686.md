### Fixed

- A Claude agent no longer continues again and again after it finished its work. Some models that you use through your own gateway update a step of the plan without its new status. OpenBot then kept the step as open and continued the agent up to 30 times. Now such an update alone does not make the agent continue. On a joined server, the server must also be on this version.
