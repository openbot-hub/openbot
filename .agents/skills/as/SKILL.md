---
name: as
description: Short name for /merge-as. Select a GitHub account in gh, the developer's own or a second one, for the later work on the current branch in this thread. A second account uses a fine-grained token limited to selected repositories by default. An account that did not open the pull request approves and merges it when the user asks for the merge. Use only when the user types /as.
disable-model-invocation: true
---

# As

`/as` is the same command as `/merge-as`. Read `.agents/skills/merge-as/SKILL.md`
in full and obey it, with the same arguments. The user gives the same approvals
as for `/merge-as`.

Where that file says `/merge-as`, `/as` is also correct.
`/as new restricted [<account>]` is also correct and starts the fine-grained token setup. The restricted setup is the default when a second account is needed.
