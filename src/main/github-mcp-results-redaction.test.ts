import { randomBytes } from "node:crypto";
import { redactText, registerSecretValue, toLogValue } from "@openbot/logging";
import { describe, expect, it } from "vitest";
import { safeGitHubResult } from "./github-mcp-results";

const KNOWN_KEY = `ghp_${randomBytes(18).toString("hex")}`;
const SAVED_SECRET = `Saved${randomBytes(12).toString("hex")}`;
const PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----\n${randomBytes(48).toString("base64")}\n-----END PRIVATE KEY-----`;
const DOWNLOADED = { type: "text", text: "successfully downloaded text file (SHA: 1f2e3d)" } as const;

function readFile(path: string, text: string, scheme = "repo") {
  const uri = `${scheme}://openbot-e2e/app/refs/heads/main/contents/${path}`;
  const { content } = safeGitHubResult({
    content: [DOWNLOADED, { type: "resource", resource: { uri, mimeType: "text/plain", text } }],
  });
  const file = content.at(-1);
  if (file?.type !== "resource" || !("text" in file.resource)) throw new Error("The reply has no file text.");
  return { content, text: file.resource.text };
}

const KUBERNETES_JSON = JSON.stringify(
  {
    automountServiceAccountToken: false,
    imagePullSecrets: [{ name: "registry" }],
    env: [{ name: "DB_PASSWORD", valueFrom: { secretKeyRef: { name: "db", key: "password" } } }],
    volumes: [
      { name: "tls", secret: { secretName: "tls-cert" } },
      { name: "identity", projected: { sources: [{ serviceAccountToken: { path: "token" } }] } },
    ],
  },
  null,
  2,
);

describe("repository files in GitHub replies", () => {
  it.each([
    ["deploy/app.json", KUBERNETES_JSON],
    ["deploy/app.yaml", "volumes:\n  - secret:\n      secretName: tls-cert\n"],
    ["src/limits.ts", "export const limits = { max_tokens: 4096, apiKey: process.env.API_KEY };\n"],
    ["package.json", '{\n  "dependencies": { "js-tokens": "^4.0.0", "cookie": "^1.0.0" }\n}\n'],
    [
      "src/client.ts",
      `const headers = { authorization: await credential("catalog"), cookie: \`web=\${token}; Path=/\` };\n`,
    ],
    ["mongod.yaml", "security:\n  authorization: enabled\nreplication:\n  replSetName: rs0\n"],
    ["README.md", "The server uses bearer authentication.\n"],
    ["compose.yaml", `DATABASE_URL: postgres://app:\${DB_PASSWORD}@db/app\n`],
    ["db.py", 'url = "postgres://%s:%s@%s/%s"\nnamed = "postgres://%(user)s:%(password)s@db"\n'],
    ["run.sh", 'psql "postgres://$user:$password@$host/$name"\n'],
    ["deploy.sh", 'psql "postgres://app:$DB2_PASSWORD@db/app"\n'],
    [
      "src/notify.ts",
      "post(`https://discord.com/api/webhooks/{webhookId}/{discordWebhookToken}`);\n".replaceAll("{", "${"),
    ],
    ["docs/cookies.md", "Set-Cookie: theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly\n"],
    ["steps.yml", `uses: docker://alpine:3.18@sha256:${"a1".repeat(32)}\n`],
    ["Client.swift", "func send(authorization: some AuthorizationProvider) {}\n"],
    ["ci.yml", "url: postgres://{{USER}}:{{PASSWORD}}@db/app\n".replaceAll("{{", "${{")],
    ["docs/slack-app.md", "SLACK_BOT_TOKEN=xoxb-your-bot-token-here\n"],
    ["restart.sh", "systemctl --allow-interactive-authorization=no --timeout=1s restart app\n"],
    ["docs/proxy.md", "Type an address such as socks5://user:password@host:1080.\n"],
    ["pem.py", 'START = b"-----BEGIN PRIVATE KEY-----"\nEND = b"-----END PRIVATE KEY-----"\n'],
    ["publish.py", "ghp_import.ghp_import(site)\n"],
    ["net/socket.c", "struct sk_buff_head *queue = &sk->sk_receive_queue;\n"],
    ["docs/slack.md", `https://hooks.slack.com/services/T00000000/B00000000/${"X".repeat(24)}\n`],
  ])("keeps %s exact", (path, text) => {
    const reply = readFile(path, text);
    expect(reply.text).toBe(text);
    expect(reply.content).toHaveLength(2);
  });

  it("masks saved secrets, known key formats and private keys, and says that the file changed", () => {
    registerSecretValue(SAVED_SECRET);
    const file = `label: x${SAVED_SECRET}y\nsaved: ${SAVED_SECRET}\nvalue: ${KNOWN_KEY}\n${PRIVATE_KEY}\nmax_tokens: 4096\n`;
    const reply = readFile("config/app.yaml", file);
    expect(reply.text).toBe("label: [redacted]\nsaved: [redacted]\nvalue: [redacted]\n[redacted]\nmax_tokens: 4096\n");
    expect(reply.content).toHaveLength(3);
    expect(reply.content[1]).toMatchObject({ type: "text", text: expect.stringContaining("not the exact file") });
  });

  it.each([
    ["Authorization: Basic YWxhZGRpbjpvcGVuc2VzYW1l", "Authorization: [redacted]"],
    ['"Authorization": "ApiKey abcdef1234567890"', '"Authorization": "[redacted]"'],
    ["curl -H 'X-Auth: Bearer 9f2b3c4d5e6f7a8b'", "curl -H 'X-Auth: [redacted]'"],
    ["Set-Cookie: session=9f2b3c4d5e6f; HttpOnly", "Set-Cookie: [redacted]"],
    ["Cookie: theme=dark; session=9f2b3c4d5e6f", "Cookie: [redacted]"],
    [
      "Use `https://hooks.slack.com/services/T01/B01/9f2b3c4d5e6f7a8b`.",
      "Use `https://hooks.slack.com/services/[redacted]",
    ],
    ["Authorization: GenieKey 9f2b3c4d-5e6f", "Authorization: [redacted]"],
    ["key: sk-ant-api03-9f2b3c4d5e6f", "key: [redacted]"],
    ["postgres://app:s3cretpw@db/app", "postgres://app:[redacted]@db/app"],
    ["https://hooks.slack.com/services/T01/B01/9f2b3c4d5e6f7a8b", "https://hooks.slack.com/services/[redacted]"],
  ])("masks the credential in %s", (line, expected) => {
    expect(readFile("docs/api.md", `${line}\n`).text).toBe(`${expected}\n`);
  });

  it.each([".env", ".env.production", "deploy/server.env"])("masks each labeled value in %s", (path) => {
    const reply = readFile(path, "DB_PASSWORD=hunter2hunter2\n");
    expect(reply.text).toBe("DB_PASSWORD=[redacted]\n");
    expect(reply.content).toHaveLength(3);
  });

  it("masks labeled values in each reply that is not a repository file", () => {
    expect(readFile("notes.txt", "password: hunter2hunter2", "ui").text).toBe("password: [redacted]");
    const { content, structuredContent } = safeGitHubResult({
      content: [{ type: "text", text: "password: hunter2hunter2" }],
      structuredContent: { password: "hunter2hunter2" },
    });
    expect(content).toEqual([{ type: "text", text: "password: [redacted]" }]);
    expect(structuredContent).toEqual({ password: "[redacted]" });
  });

  it("masks the same file fully in a log", () => {
    registerSecretValue(SAVED_SECRET);
    const text = `password: hunter2hunter2\nsaved: ${SAVED_SECRET}\nvalue: ${KNOWN_KEY}`;
    for (const logged of [redactText(text), JSON.stringify(toLogValue({ text }))])
      for (const secret of ["hunter2hunter2", SAVED_SECRET, KNOWN_KEY]) expect(logged).not.toContain(secret);
  });
});
