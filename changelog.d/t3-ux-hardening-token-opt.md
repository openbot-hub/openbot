### Fixed

- Browser snapshots keep recent `console.log()` messages without crowding out console errors and warnings.
- Marketplace app suggestions return the full list of available apps when an unknown app name is requested.
- Workflow run inspection keeps failed and active steps ahead of finished steps and lists omitted run IDs when a run list is shortened.
- Side questions rank relevant older memories into the answer context so agents can answer questions about earlier facts.
- Email reads add a clear note to retry with `full: true` when messages are shortened.
- Agent profile reads keep installed skills visible ahead of routines and MCP server lists when output is shortened.
- Messaging place lists keep each omitted place's type (channel, private, thread, or chat).
- Connected MCP app metadata keeps visibility and result-size settings intact.
- Repeated routine and teammate turns keep privacy and pause rules intact and refresh full instructions periodically.
- Model screenshot previews stay lossless PNG for text and UI screens while still compressing photos, and background structured checks keep minimal reasoning enabled.
