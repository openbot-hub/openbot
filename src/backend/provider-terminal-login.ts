import { type ChildProcess, execFile, spawn } from "node:child_process";
import { delimiter, isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import { sourceText } from "@openbot/i18n/source";
import { Effect, type Scope } from "effect";
import type { CliLoginProcess } from "./agent/cli-login-flow";
import { waitForSuccessfulProcess } from "./agent/provider-status";
import { type AgentCliInfo, cliPathEnvironment, isExecutable } from "./cli";
import {
  type ProviderClientOperationError,
  providerCall,
  providerFailure,
  providerSync,
} from "./provider-client-effects";
import { stopProcessTree } from "./windows-process-tree";

const execute = promisify(execFile);
const OPEN_MAC = `on run argv
  tell application "Terminal"
    activate
    set loginTab to do script (item 1 of argv)
    return tty of loginTab
  end tell
end run`;
const WAIT_MAC = `on run argv
  tell application "Terminal"
    repeat
      set foundBusy to false
      repeat with candidateWindow in windows
        repeat with candidateTab in tabs of candidateWindow
          if tty of candidateTab is item 1 of argv then
            if busy of candidateTab then set foundBusy to true
          end if
        end repeat
      end repeat
      if not foundBusy then return
      delay 0.2
    end repeat
  end tell
end run`;
const CLOSE_MAC = `on run argv
  tell application "Terminal"
    repeat with candidateWindow in windows
      repeat with candidateTab in tabs of candidateWindow
        if tty of candidateTab is item 1 of argv then
          close candidateTab
          return
        end if
      end repeat
    end repeat
  end tell
end run`;

function terminalLoginCommand(executable: string): string {
  return `'${executable.replaceAll("'", "'\\''")}'`;
}

interface LinuxTerminal {
  command: string;
  args: readonly string[];
}

const LINUX_TERMINALS: readonly LinuxTerminal[] = [
  { command: "xterm", args: ["-e"] },
  { command: "xdg-terminal-exec", args: [] },
  { command: "ptyxis", args: ["--standalone", "--"] },
  { command: "gnome-terminal", args: ["--wait", "--"] },
  { command: "kgx", args: ["-e"] },
  { command: "konsole", args: ["-e"] },
  { command: "xfce4-terminal", args: ["--disable-server", "-x"] },
  { command: "mate-terminal", args: ["--disable-factory", "-x"] },
  { command: "ghostty", args: ["-e"] },
  { command: "kitty", args: [] },
  { command: "alacritty", args: ["-e"] },
  { command: "foot", args: [] },
  { command: "x-terminal-emulator", args: ["-e"] },
];

const noTerminal = (cause?: Error) =>
  providerFailure(new Error(sourceText("error.provider.piNoTerminal"), cause ? { cause } : {}));

const findLinuxTerminal = Effect.fn("ProviderTerminalLogin.findLinuxTerminal")(function* (searchPath: string) {
  const folders = searchPath.split(delimiter).filter((folder) => isAbsolute(folder));
  for (const terminal of LINUX_TERMINALS)
    for (const folder of folders) {
      const executable = join(folder, terminal.command);
      if (yield* isExecutable(executable)) return { executable, args: terminal.args };
    }
  return yield* noTerminal();
});

const openLinuxTerminal = Effect.fn("ProviderTerminalLogin.openLinuxTerminal")(function* (cli: AgentCliInfo) {
  const env = { ...process.env, ...cliPathEnvironment(cli) };
  const terminal = yield* findLinuxTerminal(env.PATH ?? "");
  return yield* Effect.callback<ChildProcess, ProviderClientOperationError>((resume) => {
    const child = spawn(terminal.executable, [...terminal.args, cli.executable], { stdio: "ignore", env });
    child.once("spawn", () => resume(Effect.succeed(child)));
    child.once("error", (cause) => resume(Effect.fail(noTerminal(cause))));
  });
});

export const startProviderTerminalLogin = Effect.fn("ProviderTerminalLogin.start")(function* (
  cli: AgentCliInfo,
  timeoutMs: number,
): Effect.fn.Return<CliLoginProcess, ProviderClientOperationError, Scope.Scope> {
  if (process.platform === "darwin") {
    const opened = yield* providerCall(() =>
      execute("/usr/bin/osascript", ["-e", OPEN_MAC, terminalLoginCommand(cli.executable)], {
        timeout: 30_000,
        maxBuffer: 4096,
      }),
    );
    const tty = opened.stdout.trim();
    if (!/^\/dev\/ttys\d+$/u.test(tty))
      return yield* providerSync(() => {
        throw new Error(sourceText("error.provider.terminalLoginFailed"));
      });
    yield* Effect.addFinalizer(() =>
      providerCall(() =>
        execute("/usr/bin/osascript", ["-e", CLOSE_MAC, tty], { timeout: 10_000, maxBuffer: 4096 }),
      ).pipe(Effect.ignore),
    );
    const child = yield* Effect.acquireRelease(
      providerSync(() => spawn("/usr/bin/osascript", ["-e", WAIT_MAC, tty], { stdio: "ignore" })),
      (child) => stopProcessTree(child).pipe(Effect.ignore),
    );
    return { child, done: waitForSuccessfulProcess(child, timeoutMs) };
  }
  const child = yield* Effect.acquireRelease(
    process.platform === "win32"
      ? providerSync(() =>
          spawn(
            "powershell.exe",
            [
              "-NoProfile",
              "-NonInteractive",
              "-Command",
              "$p = Start-Process -FilePath $env:OPENBOT_LOGIN_EXECUTABLE -Wait -PassThru; exit $p.ExitCode",
            ],
            {
              stdio: "ignore",
              windowsHide: true,
              env: { ...process.env, ...cliPathEnvironment(cli), OPENBOT_LOGIN_EXECUTABLE: cli.executable },
            },
          ),
        )
      : openLinuxTerminal(cli),
    (child) => stopProcessTree(child).pipe(Effect.ignore),
  );
  return { child, done: waitForSuccessfulProcess(child, timeoutMs) };
});
