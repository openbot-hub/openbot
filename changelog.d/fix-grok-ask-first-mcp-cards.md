### Fixed

- Run OpenBot built-in tools without an approval card for a Grok agent at Ask first, and show the app name and tool input on MCP app approval cards for Grok, Kimi and Mistral agents. Before, Grok agents at Ask first showed a "Grant permissions" card with internal names such as `openbot__tool_describe` and `openbot__tool_call`, and MCP app approval cards for Grok, Kimi and Mistral showed raw tool names instead of the app and action.
