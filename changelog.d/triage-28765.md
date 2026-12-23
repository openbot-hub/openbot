### Fixed

- On a Mac, OpenBot now watches the memory of the computer. Before, agents could start dev servers, browsers and subagents until the Mac ran out of memory and froze. Now, when macOS warns that memory is low, OpenBot closes agent work that has been quiet for 30 minutes. When memory is critically low, new agent messages also wait in the queue with a message that tells you what happens, and OpenBot closes idle agent sessions and unloads idle browser tabs. The waiting messages start when there is more memory.
