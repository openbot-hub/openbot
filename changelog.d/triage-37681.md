### Fixed

- Saved logins now work on sites, such as efortuna.pl, that sign in through a hidden frame with the password after the `#` in its address. Before, OpenBot stopped the sign-in and the page waited until it timed out. OpenBot still stops a saved password in any other part of an address, in the page's own address, and in the address of a frame from a different site. On a joined server, the server must also be on the new version.
