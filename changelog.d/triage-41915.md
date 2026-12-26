### Fixed

- A Dashboard card with 2 to 4 numbers now updates when the output of its update command also has a caption or another
  field that the card does not show. Before, the card refused the whole update and kept its old numbers. The agent now
  learns which fields the card does not show, and what this type of card needs when an update does not fit.
