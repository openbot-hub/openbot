import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const directory = resolve(import.meta.dirname, "../apps/mobile/src/features/email/components");
const output = resolve(directory, "email-reader-script.generated.ts");

export async function readerScriptModule() {
  const result = await Bun.build({
    entrypoints: [resolve(directory, "email-reader-page.ts")],
    target: "browser",
    format: "iife",
    minify: true,
  });
  const [script] = result.outputs;
  if (!result.success || !script) throw new Error("Cannot generate the email reader script.");
  const text = (await script.text()).replace(/<\/script/giu, "<\\/script");
  const literal = JSON.stringify(text).replaceAll("${", "$\\u007b");
  const biome = resolve(import.meta.dirname, "../node_modules/.bin/biome");
  return execFileSync(biome, ["format", `--stdin-file-path=${output}`], {
    input: `export const EMAIL_READER_SCRIPT = ${literal};\n`,
    encoding: "utf8",
  });
}

if (import.meta.main) {
  const expected = await readerScriptModule();
  if (process.argv.includes("--check")) {
    if ((await readFile(output, "utf8")) !== expected) throw new Error("Regenerate the mobile email reader script.");
  } else {
    await writeFile(output, expected);
  }
}
