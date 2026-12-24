### Fixed

- "Find models" in the custom provider window now works on a computer that connects through a proxy.
  OpenBot now uses the proxy from the system network settings, or from a proxy configuration (PAC)
  file, to read the model list and the reasoning efforts. Model servers on this computer or on the
  local network still connect directly. On macOS and Windows, OpenBot does not use a proxy that is set
  only in the `HTTPS_PROXY` environment variable.
