import type { PluginGuide } from "./plugin-guide";

export const KNOWZ_MEMORY_PLUGIN_GUIDE: PluginGuide = {
  uses: [
    {
      title: "Set up the memory from a chat",
      text: "Select Connect, then tell an agent: Set up my Knowz memory. The knowz_memory_setup tool looks at your Mac and changes nothing. The agent then asks where to keep the memories, and if all agents share one memory or each agent has its own. After your answer, a window on your Mac shows the plan of the knowz_memory_connect tool. The setup starts when you select Go on there.",
    },
    {
      title: "Choose the vaults of each agent",
      text: "The knowz_memory_open_settings tool opens a page in your browser with your Knowz vaults and your agents. For each vault, you choose if an agent has no access, can read it, or can read and write there. A new setting applies from the next chat, with no restart.",
    },
    {
      title: "Write rules for what is saved where",
      text: "Each vault can have two rules in your own words: what belongs there, and when to look there. The agent reads them before it saves or searches. The rules guide the model, but they do not change which vaults an agent can open.",
    },
    {
      title: "Protect a vault",
      text: "Agents can read a protected vault, and their memory tools cannot save, change, move or delete anything in it. Use it for notes that only people must change. An agent that can run commands on your Mac has your rights there, so protection covers the memory tools only.",
    },
    {
      title: "Check the memory",
      text: "Ask an agent: Check if my Knowz memory works. The knowz_memory_setup tool does the checks, and names the command that repairs a problem.",
    },
  ],
  faq: [
    {
      question: "Do I need a Knowz account, and what does it cost?",
      answer:
        "You do not need an account. The agents can remember in a file on your Mac, with no sign-in. That file has no automatic backup, and a search there finds words and not the meaning, unless you run your own model for that. With a Knowz account, you sign in on a page in the browser, compare a code and approve. The plugin is open source under the MIT license. Knowz has a free plan with a limit for new items each day and for storage. The Knowz pricing page shows the limits of each plan.",
    },
    {
      question: "Where are my memories, and who gets them?",
      answer:
        "They are in the vaults of your Knowz account, or in a file on your Mac, as you choose. A person who can open a vault in Knowz can read the memories in it. A memory that an agent finds also goes to the provider of the model that the agent uses. Your chats and workspaces stay on the computer that runs OpenBot.",
    },
    {
      question: "What does Knowz Memory install, and how do I remove it?",
      answer:
        "After you agree in the chat, it installs the command knowz-openbot with npm, a small program that starts when you log in to the Mac, two skills in ~/.agents/skills and an icon in the Applications folder. OpenBot restarts when no agent works. To remove all of it, run these commands in the Terminal app, in this order: knowz-openbot disconnect, knowz-openbot uninstall, npm uninstall -g @knowzai/openbot-memory. Then disconnect the app in the Marketplace. What the agents saved in Knowz stays in Knowz.",
    },
    {
      question: "What happens to the memories that OpenBot has now?",
      answer:
        "They stay in OpenBot, but the connected agents do not see them. The settings page can copy them to Knowz. It shows you the list first, and OpenBot keeps its own copy. The command knowz-openbot disconnect gives the agents their OpenBot memory again. It does not copy new memories from Knowz back to OpenBot.",
    },
    {
      question: "Does it work on Windows, on Linux or on a joined server?",
      answer:
        "The setup works only with the OpenBot app on a Mac, version 0.94.0 or later, with Node.js 22.18 or later. The app runs on the computer that runs OpenBot, so a joined server must also be a Mac with the OpenBot app. On another system, the tools change nothing and say why. The README of the plugin on GitHub has manual steps for OpenBot in a container or on another system.",
    },
    {
      question: "Why does OpenBot show Hindsight as the memory of my agents?",
      answer:
        "OpenBot can connect the memory of an agent to a local Hindsight server. Knowz Memory uses that setting with the address of its own program on your Mac. You need no Hindsight account, and nothing goes to Hindsight. The program checks a key for each agent, and opens only the vaults that you gave to that agent.",
    },
  ],
  sources: [
    { label: "Knowz Memory: Source and README", url: "https://github.com/knowz-io/openbot-knowz-plugin" },
    { label: "Knowz Memory on npm", url: "https://www.npmjs.com/package/@knowzai/openbot-memory" },
    { label: "Knowz", url: "https://knowz.io" },
    { label: "Knowz: Pricing", url: "https://knowz.io/pricing" },
    { label: "Knowz: Privacy policy", url: "https://knowz.io/privacy" },
  ],
  checkedAt: "2026-12-25",
};
