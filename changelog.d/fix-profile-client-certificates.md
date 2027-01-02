### Fixed

- Give OpenBot's trusted root certificate file (`SSL_CERT_FILE`) and host process environment to provider profile, channel routing, summary, review, and media clients. Before, direct chat worked behind antivirus or corporate TLS inspection while channel routing failed with `SELF_SIGNED_CERT_IN_CHAIN` on providers with a dedicated side client.
