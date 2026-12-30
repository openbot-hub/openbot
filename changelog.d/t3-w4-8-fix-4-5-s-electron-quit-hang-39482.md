### Fixed

- Stop the desktop app from hanging for 4 to 5 seconds when you quit while a local server or proxy
  holds an open HTTP keep-alive or WebSocket connection. OpenBot now closes active server
  connections immediately on shutdown, bounds the WebRTC bridge close wait, skips redundant host
  runtime stops, and runs independent teardown steps at the same shutdown order in parallel.
- Stop joined desktop and web clients from stalling under low load during streaming replies and
  agent list updates. OpenBot now separates WebRTC data channel queues, reassembles fragmented
  frames without extra work per fragment, compares synced rosters without full JSON sorting,
  skips message-extension and preview-URL scans on delta events, and paces web client model-source
  and queue reads.
