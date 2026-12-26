### Fixed

- A Gemini agent now continues its work in a new session when Google refuses the request with "Function
  call is missing a thought_signature". Before, a scheduled run or a chat reply stopped with this error,
  and the next message in the chat could fail too. A joined server must be on the new version.
