### Fixed

- Voice conversations now wait for the full "Pause before sending" when you change it from 1.5 seconds, so a short
  stop no longer splits your sentence. Before, a finished sentence was sent after about a fifth of that time. A
  pause shorter than 1.5 seconds is now also the full wait. At 1.5 seconds, OpenBot can still send a finished
  sentence sooner, and Settings > Voice now says so.
