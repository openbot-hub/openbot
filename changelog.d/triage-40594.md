### Fixed

- OpenRouter, DeepSeek and Inception agents keep working after OpenBot updates Pi. Before, OpenBot could remove the old
  Pi version while these agents still used it, and every new message then failed until you restarted OpenBot.
