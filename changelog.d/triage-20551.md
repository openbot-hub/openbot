### Fixed

- Slack, Discord and Telegram show "Reconnecting" in Marketplace while OpenBot connects to them
  again, with a note and a Reconnect button. Before, they showed "Connected" with no Reconnect
  button, while messages got no answer.
- Agents say why Slack or Telegram does not work now: no answer, an error code, a call limit with its
  end time, or no answer from the OpenBot service. They also say that you can wait or use Reconnect.
  Before, they got only "This connection does not run now.". A server must also be on this version
  for this.
- When a connected Slack stops answering, agents say why: no answer from Slack, an error on its side,
  a call limit, or ended access. Before, they got "The platform refused the call: no_answer" and
  looked for a wrong connection or place id. A Slack call with no answer now ends after 60 seconds.
- The note of a Slack, Discord, Telegram or WhatsApp connection in Marketplace shows in full in a
  narrow window. Before, its end was cut off.
