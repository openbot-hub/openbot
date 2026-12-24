import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { normalizePath, type Plugin } from "vite";

export const THIRD_PARTY_LICENSES_FILE = "THIRD-PARTY-LICENSES.txt";

const LICENSE_FILE = /^(?:licen[sc]e|copying|notice)/iu;
const MODULES_FOLDER = "/node_modules/";
const SEPARATOR = `\n\n${"=".repeat(80)}\n\n`;

export function thirdPartyLicenses(projectRoot: string): () => Plugin {
  const licenses = new Map<string, string>();
  return () => ({
    name: "openbot-third-party-licenses",
    apply: "build",
    generateBundle(_options, bundle) {
      if (this.meta.watchMode) return;
      const folders = new Set<string>();
      for (const file of Object.values(bundle)) {
        if (file.type !== "chunk") continue;
        for (const id of file.moduleIds) {
          const folder = packageFolder(id);
          if (folder) folders.add(folder);
        }
      }
      const missing: string[] = [];
      for (const folder of folders) {
        const { name, title, text } = packageLicense(projectRoot, folder);
        if (text) licenses.set(title, text);
        else missing.push(name);
      }
      if (missing.length > 0) {
        throw new Error(
          `These bundled libraries have no license file: ${missing.join(", ")}. Put the license text of each repository in ${copiedLicense(projectRoot, "<name>")}.`,
        );
      }
    },
    writeBundle() {
      if (this.meta.watchMode) return;
      const sections = [...licenses]
        .sort(([left], [right]) => left.localeCompare(right, "en"))
        .map(([title, text]) => `${title}\n\n${text}`);
      mkdirSync(resolve(projectRoot, "out"), { recursive: true });
      writeFileSync(
        resolve(projectRoot, "out", THIRD_PARTY_LICENSES_FILE),
        `OpenBot includes these libraries.${SEPARATOR}${sections.join(SEPARATOR)}\n`,
      );
    },
  });
}

function packageFolder(moduleId: string): string | null {
  const path = normalizePath(moduleId.replace(/^\0/u, "").replace(/\?.*$/u, ""));
  const start = path.lastIndexOf(MODULES_FOLDER);
  if (start < 0) return null;
  const nameStart = start + MODULES_FOLDER.length;
  const [scope = "", name = ""] = path.slice(nameStart).split("/");
  return path.slice(0, nameStart) + (scope.startsWith("@") ? `${scope}/${name}` : scope);
}

function packageLicense(projectRoot: string, folder: string): { name: string; title: string; text: string } {
  const manifest = JSON.parse(readFileSync(resolve(folder, "package.json"), "utf8"));
  if (!isDynamicRecord(manifest) || !isString(manifest.name)) throw new Error(`${folder} has no package name.`);
  const { name } = manifest;
  const license = isString(manifest.license) ? ` (${manifest.license})` : "";
  const copied = copiedLicense(projectRoot, name);
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && LICENSE_FILE.test(entry.name))
    .map((entry) => resolve(folder, entry.name))
    .sort();
  if (files.length === 0 && existsSync(copied)) files.push(copied);
  return {
    name,
    title: `${name} ${String(manifest.version)}${license}`,
    text: files.map((file) => readFileSync(file, "utf8").trim()).join("\n\n"),
  };
}

function copiedLicense(projectRoot: string, name: string): string {
  return resolve(projectRoot, "build/licenses", `${name.replaceAll("/", "-")}-LICENSE`);
}
