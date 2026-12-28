### Fixed

- Unify right-to-left language detection in `RIGHT_TO_LEFT_LANGUAGES` (`ar`, `ckb`, `dv`, `fa`, `he`, `iw`, `ps`, `sd`, `ug`, `ur`, `yi`), reuse it for macOS window buttons and password-protected dashboard pages, and map legacy `iw` system locales to Hebrew (`he`).
- Fix duplicated/offset activity shimmer text in right-to-left interfaces by using logical offsets and reversing the shine sweep direction.
- Preserve reading order for mixed RTL/LTR text and numbers in question cards, reset letter-spacing to `0` for RTL text and headings so connected scripts stay joined, and convert remaining physical CSS properties to logical properties in referral cards, settings `<select>` chevrons, Marketplace headers, credits explainer badges, agent dock results, CRM sheets/drawer, and connection toasts.
