### Fixed

- Voice: speech recognition models other than Whisper (Cohere Transcribe, Qwen3-ASR, Parakeet, Groq and a voice server) no longer give text that repeats one phrase many times, for example "The city of the city of the city of…". A video transcript skips that part and says that some speech in the video could not be understood. Dictation shows "OpenBot could not understand this recording". A video transcript now also says this when only part of the sound repeated. A server must also be on this version.
