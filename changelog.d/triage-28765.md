### Fixed

- On a Mac, OpenBot now watches the memory of the computer. Before, agents could start dev servers, browsers and subagents until the Mac ran out of memory and froze. Now, when macOS reports that memory is critically low, new agent messages wait in the queue with a message that tells you what happens. OpenBot also closes idle agent sessions, unloads idle browser tabs, and stops background work that has been quiet for a time (30 minutes for Claude, 10 minutes for Antigravity). The agent can then tell you what stopped. The waiting messages start when there is more memory.
