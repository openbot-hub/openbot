### Fixed

- `read_video` and local speech recognition models other than Whisper (including Cohere Transcribe,
  Qwen3-ASR, and Parakeet) now reject transcripts that end in a repeated phrase loop instead of
  returning dozens of repeated words without a warning. When a video part loops, `read_video` skips
  that part and adds the note that some speech in the video could not be understood.
