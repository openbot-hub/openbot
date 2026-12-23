import type { PluginGuide } from "./plugin-guide";

export const UPLOAD_POST_PLUGIN_GUIDE: PluginGuide = {
  uses: [
    {
      title: "See your accounts",
      text: "The list_users tool lists your Upload-Post profiles and the social media accounts that are connected to each one. The get_connect_link tool gives you a link to connect or reconnect an account.",
    },
    {
      title: "Publish and schedule posts",
      text: "The upload_video, upload_photos and upload_text tools publish a post on one or more networks now, on a date, or in the next free queue slot. The upload_document tool does the same with a PDF, PowerPoint or Word file on LinkedIn. The get_status tool shows the result on each network.",
    },
    {
      title: "Manage the schedule and the queue",
      text: "The list_scheduled tool lists the posts that wait, edit_scheduled changes the date or the text of one, and cancel_scheduled cancels it. The preview_queue tool shows the next queue slots, and update_queue_settings changes them.",
    },
    {
      title: "Read analytics",
      text: "The get_analytics tool gives the numbers of a profile, such as followers and views, and get_post_analytics gives the numbers of one post. The get_best_times tool gives the best hours to publish for one account.",
    },
    {
      title: "Answer comments",
      text: "The get_post_comments tool lists the comments on a post, and create_comment adds a comment or answers one.",
    },
  ],
  faq: [
    {
      question: "Is the Upload-Post MCP server official?",
      answer:
        "Yes. Upload-Post runs the MCP server at mcp.upload-post.com/mcp and documents it on docs.upload-post.com. The source of the server is on GitHub under the MIT license.",
    },
    {
      question: "How do I connect Upload-Post?",
      answer:
        "Sign in to your Upload-Post account through the browser. OpenBot keeps the token in encrypted storage. You can also type the API key from API Keys in Upload-Post in the connect dialog. OpenBot sends it in the Authorization header. The plugin catalog holds no secret.",
    },
    {
      question: "Does the Upload-Post MCP server cost anything?",
      answer:
        "The MCP server is included in all Upload-Post plans. The Free plan has 10 uploads a month and does not publish to TikTok. The paid plans publish to TikTok, from Basic at $24 a month.",
    },
    {
      question: "Can an agent publish without asking?",
      answer:
        "The upload tools can publish a post immediately. Before that, Upload-Post returns a preview and publishes nothing until the agent calls the tool again to confirm. A post for a later date or for the queue needs no confirmation, and you can cancel it before it goes out. Whether the agent asks you first depends on its permission mode in OpenBot, so review each post before you approve it.",
    },
    {
      question: "What data does Upload-Post get?",
      answer:
        "Upload-Post gets the requests that the agent sends: the text and media of your posts and the questions about your accounts. Upload-Post stores your posts and media and logs the API calls. Your workspaces, conversations and files stay on the computer that runs OpenBot.",
    },
  ],
  sources: [
    { label: "Upload-Post: MCP server", url: "https://docs.upload-post.com/guides/mcp-server-integration" },
    {
      label: "Upload-Post: MCP tools and permissions",
      url: "https://docs.upload-post.com/guides/mcp-tool-permissions",
    },
    { label: "Upload-Post: MCP server source", url: "https://github.com/Upload-Post/upload-post-mcp" },
    { label: "Upload-Post: Plans", url: "https://www.upload-post.com/pricing/" },
    { label: "Upload-Post: Privacy policy", url: "https://www.upload-post.com/data-and-privacy-policy/" },
  ],
  checkedAt: "2026-12-23",
};
