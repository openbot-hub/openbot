### Fixed

- An agent that moved to a backup model after a Gemini usage limit no longer goes back to Gemini
  before the reset time that Gemini gave. Before, OpenBot showed "Usage limit ended" after about
  15 minutes while Gemini still had a small part of its quota left, and the next turns failed and
  moved to the backup again.
