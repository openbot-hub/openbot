### Fixed

- When dictation finds no words, the message "No speech was detected." can now show "I speak another
  language". Select your language there, for example Telugu, and OpenBot downloads the larger speech
  model for it. "Try again" then transcribes the same recording. Before, dictation did not say that
  its default model knows only 25 European languages.
- "Try again" after a long dictation with no words now uses the full recording. Before, it could use
  only the last part.
