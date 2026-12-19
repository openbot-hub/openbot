### Fixed

- OpenBot writes less data to disk when several long replies arrive at the same time.
  Replies still appear at the same speed. OpenBot now saves unfinished replies every five
  seconds instead of every second. If the app crashes, you can lose up to five seconds
  of an unfinished reply.
