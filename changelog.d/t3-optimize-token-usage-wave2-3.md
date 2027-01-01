### Changed

- Avoid duplicate browser snapshots in `run_script`, hoist repeated subframe URLs in browser
  snapshots, and compact passing Computer Use step summaries.
- Move static instructions ahead of dynamic turn data in finish checks, memory reviews, follow-up
  reviews, and channel prompts to increase prompt-cache reuse.
- Skip unnecessary finish checks on short closing replies and trivial memory reviews, and enable
  prompt caching on agent profile generation.
