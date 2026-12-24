### Fixed

- When a file that you attach in the desktop app for a joined server gets no upload progress for a
  minute, the file now says "No progress. Check your connection." The upload keeps trying. Before,
  it could show "0 B of 11.3 MB" for 10 minutes with no message.
- When such an upload stops after 10 minutes with no progress, the message now says in plain words
  what happened and what to do, with Retry. Before, it showed a technical WebRTC text.
