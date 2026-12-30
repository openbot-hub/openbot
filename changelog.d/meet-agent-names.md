### Fixed

- In a Google Meet call, the agent now answers a typed chat message that starts with “OpenBot” or the
  agent's name, such as “OpenBot, what did we decide?”. Before, it ignored the message unless it
  started with `@`. After 5 such messages in a row from one person, the agent asks for `@`, so that
  two agents do not answer each other without end. On a joined server, the server must also be on the
  new version.
- In a Google Meet call, the agent now answers after the Portuguese greeting “Ei”, such as “Ei, Luna,
  tudo bem?”.
- In a Google Meet call, the agent now answers in Thai, Chinese and Japanese when the next word
  follows its name with no space, such as “小明帮我总结” or “ลูนาสรุปประชุมให้หน่อย”.
