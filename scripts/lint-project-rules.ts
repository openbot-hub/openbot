import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Schema } from "effect";

const ROOT = resolve(import.meta.dirname, "..");
const CONFIG = "biome.full.json";
const FullConfig = Schema.Struct({
  linter: Schema.Struct({ rules: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown)) }),
});

const { linter } = Schema.decodeUnknownSync(FullConfig)(JSON.parse(readFileSync(resolve(ROOT, CONFIG), "utf8")));
const rules = Object.entries(linter.rules).flatMap(([group, entries]) =>
  Object.keys(entries).map((rule) => `--only=${group}/${rule}`),
);
if (rules.length === 0) throw new Error(`${CONFIG} has no project rules.`);

const paths = process.argv.slice(2);
const result = spawnSync(
  "biome",
  ["lint", `--config-path=${CONFIG}`, "--max-diagnostics=none", ...rules, ...(paths.length > 0 ? paths : ["."])],
  { cwd: ROOT, stdio: "inherit" },
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
