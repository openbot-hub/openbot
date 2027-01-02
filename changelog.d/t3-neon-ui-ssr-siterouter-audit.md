### Fixed

- Show clear keyboard focus rings on toast close buttons, provider low-usage badges, order form
  choices and steppers, cookie controls, footer actions, and Marketplace cards. Before, these
  controls had no visible outline, low-contrast rings, or a double focus ring.
- Keep guide tables scrollable and wrap long download button labels on narrow phone screens. Before,
  wide guide tables and the Apple silicon download button ran past the right edge at 320 px.
- Translate email send confirmation cards in all interface languages, follow the system 24-hour
  clock on dashboard next-update times, and use regional digits and list punctuation in compact
  numbers, file sizes, and lists. Before, email send cards stayed in English, dashboard next-update
  times used a 12-hour clock, and compact numbers, small file sizes, and lists ignored the regional
  format.
- Delete empty App Studio room data immediately when sharing stops, prevent late visitor requests
  from saving new data to a stopped app, retry cleanup when deletion fails, and ignore
  unauthenticated owner requests when counting an account's monthly live allowance. Before, empty
  rooms kept their state for up to 10 minutes after sharing stopped, late requests during cache
  expiry could save data again, failed deletions were not retried, and unauthenticated owner
  requests could spend the account allowance.
