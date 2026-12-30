### Fixed

- Dictation in Thai is faster and has fewer wrong words. On a computer in Thai, OpenBot now uses TinyASR and no longer
  stays on Whisper large-v3 turbo, which it selected before. The first dictation after the update downloads about 70 MB.
  A speech model that you selected yourself does not change: you can select TinyASR in Settings > Voice.
- When you select Thai in Settings > Voice > Language while Parakeet is in use, OpenBot now selects TinyASR.
