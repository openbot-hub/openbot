### Fixed

- When an OpenCode model stops in the middle of a reply several times, the steps now show the note "The model stopped
  before it finished. OpenCode tried again." one time in each turn. Before, each new try added the same note again, so
  one message could show it many times. The server must also be on the new version.
