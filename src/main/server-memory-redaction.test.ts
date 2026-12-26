import { redactText } from "@openbot/logging";
import { describe, expect, it } from "vitest";
import { maskedCommandLine } from "./server-memory";

const SECRET = "hunter2abc";
const shown = (...parts: string[]) => redactText(maskedCommandLine(`${parts.join("\0")}\0`));

describe("the command of a stopped program", () => {
  it.each([
    ["--password", SECRET],
    [`--password=${SECRET}`],
    ["--api-key", SECRET],
    ["--token", SECRET],
    ["-p", SECRET],
    ["-P", SECRET],
    ["-k", SECRET],
    ["--pass", SECRET],
    ["-u", `joe:${SECRET}`],
    ["--user", `joe:${SECRET}`],
    ["--auth", `joe:${SECRET}`],
    [`--auth=joe:${SECRET}`],
    ["--proxy-user", `joe:${SECRET}`],
    [`--proxy-user=joe:${SECRET}`],
    ["--proxyauth", `joe:${SECRET}`],
    [`--proxyauth=joe:${SECRET}`],
    ["--proxyauth", SECRET],
    ["--apikey", SECRET],
    ["--login", `joe:${SECRET}`],
    [`--login=joe:${SECRET}`],
    ["--upstream", `http://joe:${SECRET}@proxy.example:3128`],
    ["--password", `${SECRET} with spaces`],
  ])("masks the value of %s", (...options) => {
    const command = shown("python3", "proxy.py", "1080", ...options, "--verbose");
    expect(command).not.toContain(SECRET);
    expect(command).toContain("python3 proxy.py 1080");
    expect(command).toContain("--verbose");
  });

  it("keeps the words that name the program", () => {
    expect(shown("python3", "-u", "proxy.py", "--port", "1080")).toBe("python3 -u proxy.py --port 1080");
    expect(shown("python3", "-m", "http.server", "8000")).toBe("python3 -m http.server 8000");
    expect(shown("uvicorn", "main:app", "--bind", "0.0.0.0:8000")).toBe("uvicorn main:app --bind 0.0.0.0:8000");
    expect(shown("ssh", "-N", "-L", "1080:localhost:22", "host")).toBe("ssh -N -L 1080:localhost:22 host");
  });

  it("masks a password of only digits", () => {
    expect(shown("curl", "-u", "joe:12345", "--proxy-user", "joe:12345")).not.toContain("12345");
  });
});
