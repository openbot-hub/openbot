### Changed

- Connect to joined servers faster in the web client and desktop app. The web client now loads
  model metadata in parallel with the model list, sends browser tab state requests in parallel, and
  skips tab state requests on both web and desktop when no browser tabs are open.
- Stream replies and scroll more smoothly in long conversations. Streaming updates now reconcile
  only the active message row, the chat list avoids rebuilding key strings on each update, and the
  scroll rail uses binary search and windowed off-screen spacers.
