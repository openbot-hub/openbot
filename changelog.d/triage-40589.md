### Changed

- Dictation with the default Parakeet model makes fewer mistakes, above all with a quiet voice, noise or echo. OpenBot
  downloads the new version of the model (about 640 MB) once, in the background, after you dictate. Until OpenBot loads
  it, after a restart or a pause of 5 minutes, dictation works with the version that you have.
- In Settings > Voice, when dictation uses Parakeet and you select English under Language, dictation now uses Parakeet
  Unified EN. It writes only English, shows the text while you speak, and is about half the download of Whisper. Other
  languages still use Whisper, and Automatic goes back to Parakeet.
