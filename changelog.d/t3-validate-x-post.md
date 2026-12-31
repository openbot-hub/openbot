### Changed

- Keep TinyASR as the default local speech model, rank Parakeet Ultra first for English and European languages in Settings > Voice and Settings > Wisper, add separate Automatic model updates toggles (enabled by default) for dictation and spoken replies, and show a dismissible upgrade banner in those settings plus a one-time toast after chat or Wisper dictation when a better local model fits the user's languages.
- Use Parakeet Ultra as the default speech model for new Google Meet setups. Existing installations with Parakeet TDT 0.6B v3 on disk keep it until changed.
- Move existing installations with no saved model choice from Parakeet TDT 0.6B v3 (and from Whisper large-v3 turbo in Arabic, Bengali, Hindi, and Tamil) to TinyASR automatically, and grade Whisper large-v3 turbo lower on Hindi and Tamil.
