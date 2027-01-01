import type { PluginGuide } from "./plugin-guide";

export const ADAPTLYPOST_PLUGIN_GUIDE: PluginGuide = {
  uses: [
    {
      title: "See your accounts",
      text: "The list_workspaces tool lists your AdaptlyPost workspaces, and list_accounts lists the social media accounts that are connected to each one. The get_me tool says whether the connection can draft, schedule or publish.",
    },
    {
      title: "Draft, schedule and publish posts",
      text: "The validate_post tool checks a post against the rules of each platform, and create_post saves it as a draft, schedules it, adds it to a posting queue or publishes it now. The bulk_schedule_posts tool schedules many posts at once, and the recurring post tools repeat a post on a schedule.",
    },
    {
      title: "Add media and AI content",
      text: "The upload_media tool puts an image or video into AdaptlyPost for a post. The generate_caption and refine_caption tools write captions, and generate_image makes AI images.",
    },
    {
      title: "Read analytics and answer your audience",
      text: "The analytics tools give an overview, a time series, a breakdown by platform and your top posts. The inbox tools list and answer comments, mentions, direct messages and Google reviews.",
    },
  ],
  faq: [
    {
      question: "Is the AdaptlyPost MCP server official?",
      answer:
        "Yes. AdaptlyPost runs the MCP server at mcp.adaptlypost.com and publishes its source in the adaptlypost/agent repository on GitHub.",
    },
    {
      question: "How do I connect AdaptlyPost?",
      answer:
        "Sign in to your AdaptlyPost account through the browser. One sign-in reaches every workspace you belong to, and OpenBot keeps the token in encrypted storage. You can also type an API token from Settings › API Tokens in AdaptlyPost in the connect dialog. OpenBot sends it as a bearer token in the Authorization header. The plugin catalog holds no secret.",
    },
    {
      question: "Does the AdaptlyPost MCP server cost anything?",
      answer:
        "The MCP server is included in every AdaptlyPost plan, from Creator at $19 a month. Each plan starts with a 7-day free trial, which needs a payment method.",
    },
    {
      question: "Can an agent publish without asking?",
      answer:
        "The create_post tool can publish a post immediately. Whether the agent asks first depends on its permission mode in OpenBot, so review each post before you approve it. A workspace that requires approval keeps each post as a draft until an Admin or Editor approves it.",
    },
    {
      question: "What data does AdaptlyPost get?",
      answer:
        "AdaptlyPost gets the requests that the agent sends: the text and media of your posts, your replies, and the questions about your accounts. AdaptlyPost stores your posts and deletes uploaded media 3 days after a post publishes. Your workspaces, conversations and files stay on the computer that runs OpenBot.",
    },
  ],
  sources: [
    {
      label: "AdaptlyPost: MCP server and setup",
      url: "https://github.com/adaptlypost/agent",
    },
    {
      label: "AdaptlyPost: API documentation",
      url: "https://adaptlypost.com/docs",
    },
    { label: "AdaptlyPost: Pricing", url: "https://adaptlypost.com/pricing" },
    {
      label: "AdaptlyPost: Privacy policy",
      url: "https://adaptlypost.com/privacy",
    },
  ],
  checkedAt: "2027-01-01",
};
