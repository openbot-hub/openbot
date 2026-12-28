### Fixed

- Voice: Cohere Transcribe, Qwen3-ASR, Parakeet, Groq and a voice server no longer give text that repeats one phrase many times, for example "The city of the city of the city of…". A video transcript leaves out that part and says that some speech in the video could not be understood. Dictation shows "OpenBot could not understand this recording". The check is for parts of up to 60 seconds, so a long dictation is never refused in full. A server must also be on this version.
