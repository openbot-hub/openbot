### Fixed

- Compact a long chat with a slow model on your own computer or network. With OpenCode and Pi, OpenBot now gives such a model 30 minutes. Before, OpenBot stopped each compaction after 5 minutes, also while the model still worked. Pi still stops a model that sends nothing for 5 minutes. When compaction fails two times, the message no longer mentions a plan limit for these models. On a server, this needs the new version on the server.
