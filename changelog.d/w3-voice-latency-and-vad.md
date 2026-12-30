### Fixed

- Voice conversations now detect the end of a spoken turn without long delays after a quiet microphone startup or gain
  dip, while keeping steady and quiet speech intact.
- Dictation and voice conversations now transcribe faster by decoding audio once per turn, capturing incremental audio
  during dictation instead of re-decoding the full recording on each preview tick, and reusing the verified local model
  fingerprint across app restarts.
- Live speech checks now run on the dedicated check worker without blocking transcription, already loaded local models
  no longer run blocking wake passes between turns, and cancelled requests no longer restart a healthy transcription
  worker.
