# What belongs in OpenBot

OpenBot is a workspace where a person or a small team runs AI agents on their own computer or server. It is for casual users, not only for developers. This page helps to decide if a feature request fits. It does not say when something gets built.

## Core

A request fits best when it makes one of these work better:

- Chats with agents, threads, channels, and agents that work together
- Agents from many providers side by side, with their models, accounts and usage limits
- Work that runs without the user: routines, workflows, follow-ups
- What agents can use: browser, Computer Use, files, memory, skills, connected apps
- Control and trust: permissions, approvals, secrets, a clear view of what agents do
- The same agents on desktop, phone, web and joined servers

## Next to the core

These exist and can get better, but a request here needs more users behind it: voice, email, CRM, Dashboard, App Studio, widgets and watch apps, Dynamic Island, remote desktop.

## Marketplace, not core

- One outside service (a shop, a bank, a CRM, a design tool) is an app, an MCP server or a skill.
- One profession or hobby (trading, lessons, food logs) is an agent template, a skill or an App Studio app.
- One more agent CLI is a custom ACP agent, until many users ask for it.

A request for a new Marketplace app is in scope and stays open in its own list, but it does not change the core.

## Out of scope

- A product of its own: a screen-time tool, a network monitor, an uninstaller, a Linux distribution, model training.
- Hosting for the server code or databases of users.
- Requests about our marketing, partners or community, and thank-you notes. They are not features.
- Problems in the user's own project, prompts or custom tools.
- Chats, files or commands stored in our cloud. They stay on the host computer.
- Weaker protection for one feature, such as a looser sandbox for agent pages (#7754) or secrets that are not hidden.
- Members of a joined server who bring their own provider account (#1925).
- Approve or reply from a phone notification: it cannot reach the host reliably (#2059).
- The OpenBot host on a phone.

## Usually no

These are patterns, not decisions. Such a request needs many users, and a maintainer decides.

- A second way to do what separate agents, or an existing setting, already do (#2357, #1927).
- One more voice or speech provider that few people ask for (#9566, #9731, #34962).
- A setting for one button or one row (#10300, #41531).
- A status that OpenBot must guess from text. A wrong status is worse than none (#3501).

## When it is not clear

1. Would a casual user understand it without help? If not, make it simpler first.
2. Does it work on joined servers, or is there a clear reason why not?
3. Does it add a setting, a mode or a concept that everybody sees? Then many users must need it.
4. Is there a smaller version that solves the same problem? Rate that one.
5. A new idea that this page does not name is not out of scope. Say that it is not clear, and let a maintainer decide.
