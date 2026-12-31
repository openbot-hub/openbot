### Added

- Experimental: agents can now run on another of your computers. Add a VPS, a PC or a laptop
  that you own in Server Settings > Sharing, then select the computer under Effort in the model picker of a chat. Claude
  or ChatGPT then works on that computer, with its own shell and AI sign-in. The choice in the main chat
  also applies to the threads, routines and channels of the agent, and a thread can have its own. Both computers need this version of OpenBot.
- Work on another computer continues when your computer sleeps, loses its connection or closes OpenBot.
  When OpenBot is back, the chat shows what the agent did and follows it to the end. When the agent needs
  a memory or another OpenBot tool, it waits for your computer.
- OpenBot can install itself on your VPS over SSH. Select "New server on another computer", write an address
  such as `root@203.0.113.7`, and select "Install over SSH". It uses your SSH key. Agents then reach
  the VPS over SSH, and over the usual connection when SSH does not answer. For a computer that
  you already have, open Server Settings > Sharing and select "Add computer". Pick a computer from your SSH
  settings, or write its IP address, username and port. OpenBot looks for OpenBot there, connects it, and
  installs nothing until you ask for it. You need no terminal: OpenBot checks the SSH
  key of your runner by itself, and asks you one time to trust a new computer.
- Server Settings > Sharing lists the computers that you added and how each one is connected. A map
  shows them around this computer. Remove a computer to
  bring its agents back, and add it again at any time, over SSH or from your account.
- Give each of your computers its own name and icon in Server Settings > Sharing. Select one of 20 icons
  or upload an image. The model picker shows them.
- Memories, chats and channels stay on one computer, so all agents share the same knowledge. The
  files of the agent and the shared folder are copied between the two computers, with no need for
  Git. A file over 20 MB is copied only when the agent needs it; the agent knows that it exists and gets it by itself.
  When a file changed on both, OpenBot keeps both versions. Deleted files stay recoverable for 30 days.
