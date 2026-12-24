import { unzipOfficeXml } from "@openbot/contracts/office-zip";

export type OfficeTextKind = "docx" | "pptx" | "xlsx";

export interface OfficeText {
  text: string;
  complete: boolean;
}

const MAX_TEXT_LENGTH = 4_000_000;

const OFFICE_PARTS: Record<OfficeTextKind, RegExp> = {
  docx: /^word\/document\.xml$/u,
  pptx: /^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d{1,6}\.xml)$/u,
  xlsx: /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]{1,200}\.xml)$/u,
};

type XmlToken =
  | { kind: "text"; value: string }
  | { kind: "open"; name: string; attributes: string; empty: boolean }
  | { kind: "close"; name: string };

function localName(name: string): string {
  return name.slice(name.indexOf(":") + 1);
}

function* xmlTokens(xml: string): Generator<XmlToken> {
  let at = 0;
  while (at < xml.length) {
    const start = xml.indexOf("<", at);
    if (start === -1) return;
    if (start > at) yield { kind: "text", value: xml.slice(at, start) };
    const end = xml.indexOf(">", start);
    if (end === -1) return;
    const tag = xml.slice(start + 1, end);
    at = end + 1;
    if (tag.startsWith("/")) yield { kind: "close", name: localName(tag.slice(1).trimEnd()) };
    else if (!tag.startsWith("!") && !tag.startsWith("?")) {
      const empty = tag.endsWith("/");
      const body = empty ? tag.slice(0, -1) : tag;
      const space = body.search(/\s/u);
      yield {
        kind: "open",
        name: localName(space === -1 ? body : body.slice(0, space)),
        attributes: space === -1 ? "" : body.slice(space),
        empty,
      };
    }
  }
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXmlText(value: string): string {
  return value.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/giu, (whole, entity: string) => {
    const named = NAMED_ENTITIES[entity.toLowerCase()];
    if (named) return named;
    const code = /^#x/iu.test(entity) ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function attribute(attributes: string, name: string): string | null {
  for (const match of attributes.matchAll(/\s([\w:.-]{1,100})\s{0,8}=\s{0,8}(?:"([^"]*)"|'([^']*)')/gu)) {
    if (match[1] === name) return decodeXmlText(match[2] ?? match[3] ?? "");
  }
  return null;
}

class LimitedText {
  #parts: string[] = [];
  #length = 0;
  complete = true;

  add(text: string): boolean {
    if (!this.complete) return false;
    const room = MAX_TEXT_LENGTH - this.#length;
    if (text.length > room) this.complete = false;
    const kept = this.complete ? text : text.slice(0, room);
    this.#parts.push(kept);
    this.#length += kept.length;
    return this.complete;
  }

  toString(): string {
    return this.#parts.join("");
  }
}

function addParagraphs(xml: string, output: LimitedText): void {
  let textDepth = 0;
  let runDepth = 0;
  let fallbackDepth = 0;
  for (const token of xmlTokens(xml)) {
    if (token.kind === "text") {
      if (textDepth > 0 && fallbackDepth === 0 && !output.add(decodeXmlText(token.value))) return;
      continue;
    }
    if (token.name === "Fallback") {
      if (token.kind === "close") fallbackDepth = Math.max(0, fallbackDepth - 1);
      else if (!token.empty) fallbackDepth += 1;
      continue;
    }
    if (fallbackDepth > 0) continue;
    if (token.kind === "close") {
      if (token.name === "t") textDepth = Math.max(0, textDepth - 1);
      else if (token.name === "r") runDepth = Math.max(0, runDepth - 1);
      else if (token.name === "p" || token.name === "tr") output.add("\n");
      else if (token.name === "tc") output.add("\t");
      continue;
    }
    if (token.name === "t" && !token.empty) textDepth += 1;
    else if (token.name === "r" && !token.empty) runDepth += 1;
    else if (token.name === "br" || token.name === "cr") output.add("\n");
    else if (token.name === "tab" && runDepth > 0) output.add("\t");
  }
}

function sharedStrings(xml: string): string[] {
  const strings: string[] = [];
  let current: string[] = [];
  let inText = false;
  let phonetic = false;
  for (const token of xmlTokens(xml)) {
    if (token.kind === "text") {
      if (inText && !phonetic) current.push(decodeXmlText(token.value));
    } else if (token.name === "t") inText = token.kind === "open" && !token.empty;
    else if (token.name === "rPh") phonetic = token.kind === "open" && !token.empty;
    else if (token.name === "si") {
      if (token.kind === "open" && !token.empty) current = [];
      else {
        strings.push(token.kind === "close" ? current.join("") : "");
        current = [];
      }
    }
  }
  return strings;
}

function addSheet(xml: string, strings: readonly string[], output: LimitedText): void {
  let reference = "";
  let type = "";
  let value: string[] = [];
  let reading = false;
  let rowStarted = false;
  for (const token of xmlTokens(xml)) {
    if (token.kind === "text") {
      if (reading) value.push(decodeXmlText(token.value));
    } else if (token.kind === "open") {
      if (token.name === "c") {
        reference = attribute(token.attributes, "r") ?? "";
        type = attribute(token.attributes, "t") ?? "";
        value = [];
      } else if (token.name === "v" || token.name === "t") reading = !token.empty;
    } else if (token.name === "v" || token.name === "t") reading = false;
    else if (token.name === "c") {
      const raw = value.join("");
      const shown = type === "s" ? (strings[Number.parseInt(raw, 10)] ?? "") : raw;
      value = [];
      if (!shown) continue;
      if (!output.add(`${rowStarted ? "\t" : ""}${reference ? `${reference}: ` : ""}${shown}`)) return;
      rowStarted = true;
    } else if (token.name === "row") {
      if (rowStarted) output.add("\n");
      rowStarted = false;
    }
  }
}

interface ListedPart {
  name: string;
  title: string | null;
}

function listedParts(
  parts: ReadonlyMap<string, string>,
  folder: "ppt" | "xl",
  file: "presentation" | "workbook",
  element: "sldId" | "sheet",
): ListedPart[] {
  const targets = new Map<string, string>();
  for (const token of xmlTokens(parts.get(`${folder}/_rels/${file}.xml.rels`) ?? "")) {
    if (token.kind !== "open" || token.name !== "Relationship") continue;
    const id = attribute(token.attributes, "Id");
    const target = attribute(token.attributes, "Target");
    if (id && target) targets.set(id, target.startsWith("/") ? target.slice(1) : `${folder}/${target}`);
  }
  const listed = new Map<string, ListedPart>();
  for (const token of xmlTokens(parts.get(`${folder}/${file}.xml`) ?? "")) {
    if (token.kind !== "open" || token.name !== element) continue;
    const name = targets.get(attribute(token.attributes, "r:id") ?? "");
    if (name && parts.has(name)) listed.set(name, { name, title: attribute(token.attributes, "name") });
  }
  if (listed.size > 0) return [...listed.values()];
  const pattern = folder === "ppt" ? /^ppt\/slides\/slide/u : /^xl\/worksheets\//u;
  return [...parts.keys()]
    .filter((name) => pattern.test(name))
    .sort((left, right) => partNumber(left) - partNumber(right))
    .map((name) => ({ name, title: null }));
}

function partNumber(name: string): number {
  return Number(/(\d{1,6})\.xml$/u.exec(name)?.[1] ?? 0);
}

export function officeText(bytes: Uint8Array, kind: OfficeTextKind): OfficeText {
  const decoder = new TextDecoder();
  const parts = new Map(
    Object.entries(unzipOfficeXml(bytes, OFFICE_PARTS[kind])).map(([name, part]) => [name, decoder.decode(part)]),
  );
  const output = new LimitedText();
  if (kind === "docx") {
    const document = parts.get("word/document.xml");
    if (document === undefined) throw new Error("The Word file has no document part.");
    addParagraphs(document, output);
  } else if (kind === "pptx") {
    const slides = listedParts(parts, "ppt", "presentation", "sldId");
    if (slides.length === 0) throw new Error("The PowerPoint file has no slides.");
    for (const [index, { name }] of slides.entries()) {
      output.add(`--- slide ${index + 1} ---\n`);
      addParagraphs(parts.get(name) ?? "", output);
    }
  } else {
    const strings = sharedStrings(parts.get("xl/sharedStrings.xml") ?? "");
    const sheets = listedParts(parts, "xl", "workbook", "sheet");
    if (sheets.length === 0) throw new Error("The Excel file has no sheets.");
    for (const [index, { name, title }] of sheets.entries()) {
      output.add(`--- sheet ${title ?? index + 1} ---\n`);
      addSheet(parts.get(name) ?? "", strings, output);
    }
  }
  return { text: output.toString().trim(), complete: output.complete };
}
