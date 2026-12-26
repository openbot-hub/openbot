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
    ["-c", `joe:${SECRET}`],
    ["-a", `joe:${SECRET}`],
    ["-L", `joe:${SECRET}@proxy.example:1080`],
    [`-L=socks5://joe:${SECRET}@:1080`],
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
    expect(shown("bash", "-c", "npm run dev:web")).toBe("bash -c npm run dev:web");
    expect(shown("uvicorn", "--reload", "main:app")).toBe("uvicorn --reload main:app");
    expect(shown("ssh", "-N", "-L", "localhost:1080:db:5432", "joe@host")).toBe(
      "ssh -N -L localhost:1080:db:5432 joe@host",
    );
  });

  it("leaves out an argument that is too long to check", () => {
    expect(shown("python3", "-c", `${"x".repeat(5000)}${SECRET}`)).toBe("python3 -c");
  });

  it("masks a password of only digits", () => {
    expect(shown("curl", "-u", "joe:12345", "--proxy-user", "joe:12345", "--login", "joe:12345")).not.toContain(
      "12345",
    );
  });
});
