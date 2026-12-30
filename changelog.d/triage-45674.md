### Fixed

- A workflow with a **New email** trigger, and your email rules, now also get an email that the mail server did not
  announce. OpenBot looks for new mail every two minutes. Before, such an email waited until the next email arrived,
  sometimes for more than an hour. On a joined server, the server must also be on the new version.
