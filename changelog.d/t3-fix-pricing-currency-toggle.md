### Fixed

- Pricing page currency toggle: changing currency now keeps the toggle buttons mounted, preserves keyboard focus for arrow-key switching, applies later pre-hydration currency clicks, and updates visible amounts in the same render as the currency symbol. Before, each currency change replaced the toggle elements, dropped keyboard focus after one arrow press, ignored any second currency click made before the page finished loading, and briefly showed the previous currency's number with the new symbol.
