import * as nodeFs from "node:fs";
import * as nodeFsPromises from "node:fs/promises";
import { createRequire } from "node:module";

export const fsWithoutAsarArchives: typeof nodeFs = process.versions.electron
  ? createRequire(import.meta.url)("original-fs")
  : nodeFs;

export const fsPromisesWithoutAsarArchives: typeof nodeFsPromises = process.versions.electron
  ? createRequire(import.meta.url)("original-fs").promises
  : nodeFsPromises;
