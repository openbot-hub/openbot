### Fixed

- Claude agents work again on Claude accounts that refused OpenBot's requests with "Credit balance is too low" while the Claude plan still had usage left. When Claude refuses a message for this reason, OpenBot sends it again once in the standard way that Claude Code uses, and keeps that way for the Claude account until OpenBot restarts or you sign in to a different Claude account. Other accounts do not change.
