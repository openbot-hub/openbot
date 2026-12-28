### Changed

- A workflow agent step now waits for your answer when its agent asks you something. Answer the card
  minutes or hours later, and the run continues with your answer. Before, the step ended after 10
  minutes, or after about 3 minutes with Antigravity, your answer went to the chat as a loose message,
  and you had to retry the step. When you write in the chat instead of answering the card, or OpenBot
  restarts, the step fails and tells you to run it again, so the next step does not run without your
  answer. Use Stop to end a run that waits. On a joined server, the server must also be on the new
  version.
