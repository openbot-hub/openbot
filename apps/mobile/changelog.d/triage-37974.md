### Fixed

- Formulas between `$$` signs in the labels of a Mermaid diagram now show as formulas. Before, the labels showed the formula code.

### Security

- When remote content needs a click, a diagram with a remote address written in character codes now waits for Load diagram too. Before, some of these diagrams loaded the address at once.
