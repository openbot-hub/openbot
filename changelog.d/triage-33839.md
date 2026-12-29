### Fixed

- Trace could count a model call more than once or miss it when the model only called tools. Trace now uses the reported call count when available and shows waiting time separately from tool execution. **Update the server too if you use a joined server.**
