### Fixed

- On iPhone, Talk to Agent from Siri, the Action Button, Shortcuts or a widget could stop at once with "Dictation
  stopped" when the microphone was not free yet. OpenBot now tries the microphone again for up to 4 seconds. If it
  still cannot start, the message says what to check, also with Phone recognizer.
