### Fixed

- An agent on another server and a connected app can now download a safe archive from a finished task. Before, OpenBot refused some archives, for example one with a file named `logo@2x.png`, because the name looks like an email address. When OpenBot refuses a file that seems to contain a password or a key, it now gives that reason. The server that sends the file must be on the new version.
