import type { PluginGuide } from "./plugin-guide";

export const GOOGLE_ANALYTICS_PLUGIN_GUIDE: PluginGuide = {
  uses: [
    {
      title: "Compare your traffic",
      text: "The agent runs a report of sessions, visitors or events by channel, page, country or device, and compares two periods.",
    },
    {
      title: "See who is active now",
      text: "The agent runs a realtime report to show the activity on your website or app at this moment.",
    },
    {
      title: "Get a regular summary",
      text: "Give the agent a routine, for example each Monday, and get a short summary of the week with the numbers that changed.",
    },
  ],
  faq: [
    {
      question: "Where do I find the property ID?",
      answer:
        "Open Google Analytics, click Admin, then Property details. The property ID is a number, for example 123456789. It is not the measurement ID, which starts with G-. Tell the agent the property ID once and ask it to remember the number. The app cannot look up your properties.",
    },
    {
      question: "Can the agent change my Google Analytics settings?",
      answer:
        "No. OpenBot asks Google only for read access (analytics.readonly), so it cannot change the settings of a property. The agent can run reports on all properties that your Google account can open, and read the names of their dimensions and metrics, also your custom ones. To remove the access, disconnect Google Analytics in OpenBot.",
    },
    {
      question: "Does the Google Analytics plugin need an API key or Google Cloud setup?",
      answer:
        "No. You click Sign in, choose your Google account, and approve the access on Google's consent page. OpenBot keeps the tokens in encrypted storage on the computer that runs it, so agents never get a token. The exchange of the sign-in code and each token refresh go through OpenBot's Signal service, which stores nothing. Your reports go directly between that computer and Google.",
    },
  ],
  sources: [
    {
      label: "Google: Find your property ID",
      url: "https://developers.google.com/analytics/devguides/reporting/data/v1/property-id",
    },
    {
      label: "Google: Analytics Data API",
      url: "https://developers.google.com/analytics/devguides/reporting/data/v1",
    },
  ],
  checkedAt: "2026-12-31",
};
