### Fixed

- An agent that reads a video without captions now gets the transcript when ElevenLabs is the speech
  recognition model in Settings > **Voice**. Before, it said that no speech recognition model is set
  up. OpenBot sends the sound of the video, the first 30 minutes at most, to ElevenLabs with your own
  API key, and ElevenLabs bills it.
- When the selected ElevenLabs or Groq model has no API key, an agent that reads such a video now asks
  you to add the key. Before, it also said that no speech recognition model is set up.
