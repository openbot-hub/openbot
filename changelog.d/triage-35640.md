### Fixed

- A Dashboard page can send many choices from one list or table to its agent. Before, each choice
  added a full copy of the list or table to the request, so about 20 choices made the request too
  long, and the page showed only "Update request was not sent. Try again." each time. When a request
  still cannot be sent, the page now gives the reason.
