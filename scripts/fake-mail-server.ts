import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Server, Socket } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createServer as createTlsServer, type TLSSocket } from "node:tls";
import { parseArgs } from "node:util";
import addressparser from "nodemailer/lib/addressparser";
import MailComposer from "nodemailer/lib/mail-composer";
import type Mail from "nodemailer/lib/mailer";

const HOST = "127.0.0.1";
const DELIMITER = "/";
const INBOX = "INBOX";
const DEFAULT_USER = "anna@northwind.test";
const DEFAULT_PASS = "fake-mail-password";
const DEFAULT_IMAP_PORT = 1993;
const DEFAULT_SMTP_PORT = 1465;
const DEFAULT_CONTROL_PORT = 1980;
const ACCOUNT_NAME = "Anna Kowalska";
const STATE_FILE = resolve(import.meta.dirname, "../.openbot-build/fake-mail-server/server.json");
const SYSTEM_FLAGS = ["\\Answered", "\\Flagged", "\\Deleted", "\\Seen", "\\Draft"];
const SERVER_CAPABILITIES = [
  "IMAP4rev1",
  "LITERAL+",
  "SASL-IR",
  "ID",
  "ENABLE",
  "IDLE",
  "NAMESPACE",
  "UIDPLUS",
  "MOVE",
  "UNSELECT",
  "SPECIAL-USE",
  "LIST-STATUS",
  "CHILDREN",
];
const LOGIN_CAPABILITIES = ["AUTH=PLAIN", "AUTH=LOGIN"];
const MAX_LITERAL_BYTES = 50 * 1024 * 1024;
const MAX_LINE_BYTES = 1024 * 1024;
const MAX_CONTROL_BODY_BYTES = 1024 * 1024;
const RECENT_SMTP_DELIVERIES = 20;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Chunk = string | Buffer;

interface HeaderField {
  name: string;
  raw: string;
  value: string;
}

interface StructuredValue {
  main: string;
  params: Map<string, string>;
}

interface MimeNode {
  header: Buffer;
  body: Buffer;
  fields: HeaderField[];
  type: string;
  subtype: string;
  params: Map<string, string>;
  disposition: StructuredValue | null;
  encoding: string;
  children: MimeNode[];
  nested: MimeNode | null;
}

interface SearchIndex {
  headers: Map<string, string[]>;
  body: string;
  sentAt: Date | null;
}

interface StoredMessage {
  uid: number;
  raw: Buffer;
  flags: Set<string>;
  internalDate: Date;
  modseq: number;
  mime: MimeNode | null;
  search: SearchIndex | null;
}

interface Person {
  name: string;
  address: string;
}

class CommandError extends Error {
  readonly status: "NO" | "BAD";

  constructor(status: "NO" | "BAD", message: string) {
    super(message);
    this.status = status;
  }
}

function refuse(message: string): CommandError {
  return new CommandError("NO", message);
}

function malformed(message: string): CommandError {
  return new CommandError("BAD", message);
}

function splitHeader(raw: Buffer): { header: Buffer; body: Buffer } {
  if (raw.subarray(0, 2).toString("latin1") === "\r\n") return { header: raw.subarray(0, 2), body: raw.subarray(2) };
  const crlf = raw.indexOf("\r\n\r\n");
  if (crlf >= 0) return { header: raw.subarray(0, crlf + 4), body: raw.subarray(crlf + 4) };
  const lf = raw.indexOf("\n\n");
  if (lf >= 0) return { header: raw.subarray(0, lf + 2), body: raw.subarray(lf + 2) };
  return { header: raw, body: Buffer.alloc(0) };
}

function parseFields(header: Buffer): HeaderField[] {
  const fields: HeaderField[] = [];
  const lines = header.toString("latin1").split(/(?<=\n)/);
  for (const line of lines) {
    if (line.trim() === "") break;
    const last = fields.at(-1);
    if (/^[ \t]/.test(line) && last) {
      last.raw += line;
      continue;
    }
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    fields.push({ name: line.slice(0, colon).trim().toLowerCase(), raw: line, value: "" });
  }
  for (const field of fields) {
    const unfolded = field.raw.slice(field.raw.indexOf(":") + 1).replace(/\r?\n/g, "");
    field.value = Buffer.from(unfolded, "latin1").toString("utf8").trim();
  }
  return fields;
}

function fieldValue(fields: readonly HeaderField[], name: string): string | null {
  return fields.find((field) => field.name === name)?.value ?? null;
}

function splitOutsideQuotes(value: string, separator: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < value.length; index++) {
    const character = value[index] ?? "";
    if (character === "\\" && quoted) {
      current += character + (value[index + 1] ?? "");
      index++;
      continue;
    }
    if (character === '"') quoted = !quoted;
    if (character === separator && !quoted) {
      parts.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  parts.push(current);
  return parts;
}

function decodeBytes(bytes: Buffer, charset: string): string {
  try {
    return new TextDecoder(charset.trim().toLowerCase() || "utf-8").decode(bytes);
  } catch {
    return bytes.toString("utf8");
  }
}

function decodeQuotedPrintable(text: string): Buffer {
  const cleaned = text.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let index = 0; index < cleaned.length; index++) {
    const hex = cleaned.slice(index + 1, index + 3);
    if (cleaned[index] === "=" && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else bytes.push(cleaned.charCodeAt(index) & 0xff);
  }
  return Buffer.from(bytes);
}

function decodeTransfer(body: Buffer, encoding: string): Buffer {
  if (encoding === "base64") return Buffer.from(body.toString("latin1").replace(/[^A-Za-z0-9+/=]/g, ""), "base64");
  if (encoding === "quoted-printable") return decodeQuotedPrintable(body.toString("latin1"));
  return body;
}

const ENCODED_WORD = /=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g;

function decodeWords(value: string): string {
  return value
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(ENCODED_WORD, (_match, charset: string, kind: string, text: string) => {
      const bytes =
        kind.toUpperCase() === "B" ? Buffer.from(text, "base64") : decodeQuotedPrintable(text.replace(/_/g, " "));
      return decodeBytes(bytes, charset.split("*")[0] ?? "utf-8");
    });
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"'))
    return trimmed.slice(1, -1).replace(/\\(.)/g, "$1");
  return trimmed;
}

function percentDecoded(value: string): Buffer {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index++) {
    const hex = value.slice(index + 1, index + 3);
    if (value[index] === "%" && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else bytes.push(value.charCodeAt(index) & 0xff);
  }
  return Buffer.from(bytes);
}

interface ExtendedSegment {
  index: number;
  value: string;
  encoded: boolean;
}

function joinExtended(segments: ExtendedSegment[]): string {
  const ordered = [...segments].sort((left, right) => left.index - right.index);
  let charset = "utf-8";
  const bytes: Buffer[] = [];
  for (const segment of ordered) {
    let value = segment.value;
    if (segment.encoded && segment.index === 0) {
      const parts = value.split("'");
      if (parts.length >= 3) {
        charset = parts[0] || charset;
        value = parts.slice(2).join("'");
      }
    }
    bytes.push(segment.encoded ? percentDecoded(value) : Buffer.from(value, "utf8"));
  }
  return decodeBytes(Buffer.concat(bytes), charset);
}

function parseStructured(value: string): StructuredValue {
  const parts = splitOutsideQuotes(value, ";");
  const main = (parts.shift() ?? "").trim().toLowerCase();
  const params = new Map<string, string>();
  const extended = new Map<string, ExtendedSegment[]>();
  for (const part of parts) {
    const equals = part.indexOf("=");
    if (equals <= 0) continue;
    const key = part.slice(0, equals).trim().toLowerCase();
    const raw = unquote(part.slice(equals + 1));
    const match = /^([^*]+)\*(\d+)?(\*)?$/.exec(key);
    if (!match?.[1]) {
      params.set(key, decodeWords(raw));
      continue;
    }
    const segments = extended.get(match[1]) ?? [];
    segments.push({
      index: match[2] ? Number(match[2]) : 0,
      value: raw,
      encoded: match[3] !== undefined || match[2] === undefined,
    });
    extended.set(match[1], segments);
  }
  for (const [key, segments] of extended) params.set(key, joinExtended(segments));
  return { main, params };
}

function splitMultipart(body: Buffer, boundary: string): Buffer[] {
  const delimiter = Buffer.from(`--${boundary}`, "latin1");
  const starts: number[] = [];
  let position = body.indexOf(delimiter);
  while (position >= 0) {
    if (position === 0 || body[position - 1] === 0x0a) starts.push(position);
    position = body.indexOf(delimiter, position + delimiter.length);
  }
  const parts: Buffer[] = [];
  for (let index = 0; index < starts.length; index++) {
    const start = starts[index] ?? 0;
    const afterDelimiter = start + delimiter.length;
    if (body.subarray(afterDelimiter, afterDelimiter + 2).toString("latin1") === "--") break;
    const lineEnd = body.indexOf(0x0a, afterDelimiter);
    if (lineEnd < 0) break;
    const next = starts[index + 1] ?? body.length;
    let end = next;
    if (end > lineEnd && body[end - 1] === 0x0a) end -= body[end - 2] === 0x0d ? 2 : 1;
    parts.push(body.subarray(lineEnd + 1, Math.max(lineEnd + 1, end)));
  }
  return parts;
}

function parseMime(raw: Buffer, defaultType = "text/plain"): MimeNode {
  const { header, body } = splitHeader(raw);
  const fields = parseFields(header);
  const contentType = fieldValue(fields, "content-type");
  const parsedType = contentType
    ? parseStructured(contentType)
    : { main: defaultType, params: new Map<string, string>() };
  let [type, subtype] = parsedType.main.split("/");
  const params = parsedType.params;
  if (!type || !subtype) {
    type = "text";
    subtype = "plain";
  }
  if (type === "text" && !params.has("charset")) params.set("charset", "us-ascii");
  const dispositionValue = fieldValue(fields, "content-disposition");
  const encoding = (fieldValue(fields, "content-transfer-encoding") ?? "7bit").trim().toLowerCase();
  const boundary = params.get("boundary");
  const childDefault = subtype === "digest" ? "message/rfc822" : "text/plain";
  const children =
    type === "multipart" && boundary ? splitMultipart(body, boundary).map((part) => parseMime(part, childDefault)) : [];
  if (type === "multipart" && children.length === 0) {
    type = "text";
    subtype = "plain";
  }
  return {
    header,
    body,
    fields,
    type,
    subtype,
    params,
    disposition: dispositionValue ? parseStructured(dispositionValue) : null,
    encoding,
    children,
    nested: type === "message" && subtype === "rfc822" ? parseMime(body) : null,
  };
}

function mimeOf(message: StoredMessage): MimeNode {
  message.mime ??= parseMime(message.raw);
  return message.mime;
}

function bodyText(node: MimeNode): string {
  if (node.type === "multipart") return node.children.map(bodyText).join("\n");
  if (node.nested) return bodyText(node.nested);
  if (node.type !== "text" || node.disposition?.main === "attachment") return "";
  return decodeBytes(decodeTransfer(node.body, node.encoding), node.params.get("charset") ?? "utf-8");
}

function searchIndexOf(message: StoredMessage): SearchIndex {
  if (message.search) return message.search;
  const mime = mimeOf(message);
  const headers = new Map<string, string[]>();
  for (const field of mime.fields)
    headers.set(field.name, [...(headers.get(field.name) ?? []), decodeWords(field.value)]);
  const date = fieldValue(mime.fields, "date");
  const parsedDate = date ? new Date(date) : null;
  message.search = {
    headers,
    body: bodyText(mime),
    sentAt: parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate : null,
  };
  return message.search;
}

function literal(bytes: Buffer): Chunk[] {
  return [`{${bytes.length}}\r\n`, bytes];
}

function nstring(value: string | null): Chunk[] {
  if (value === null) return ["NIL"];
  if (/^[\x20-\x7e]*$/.test(value) && value.length < 1000)
    return [`"${value.replace(/[\\"]/g, (character) => `\\${character}`)}"`];
  return literal(Buffer.from(value, "utf8"));
}

function list(items: readonly Chunk[][]): Chunk[] {
  const out: Chunk[] = ["("];
  items.forEach((item, index) => {
    if (index > 0) out.push(" ");
    out.push(...item);
  });
  out.push(")");
  return out;
}

function chunksToBuffer(chunks: readonly Chunk[]): Buffer {
  return Buffer.concat(chunks.map((chunk) => (typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk)));
}

function lineCount(body: Buffer): number {
  let count = 0;
  for (const byte of body) if (byte === 0x0a) count++;
  return body.length > 0 && body[body.length - 1] !== 0x0a ? count + 1 : count;
}

function addressList(value: string | null): Chunk[] {
  if (!value?.trim()) return ["NIL"];
  const addresses = addressparser(value, { flatten: true }).filter((entry) => entry.address || entry.name);
  if (addresses.length === 0) return ["NIL"];
  return list(
    addresses.map((entry) => {
      const at = entry.address.lastIndexOf("@");
      const mailbox = at > 0 ? entry.address.slice(0, at) : entry.address;
      const host = at > 0 ? entry.address.slice(at + 1) : null;
      return list([nstring(entry.name || null), ["NIL"], nstring(mailbox || null), nstring(host)]);
    }),
  );
}

function envelopeOf(node: MimeNode): Chunk[] {
  const value = (name: string) => fieldValue(node.fields, name);
  const from = value("from");
  return list([
    nstring(value("date")),
    nstring(value("subject")),
    addressList(from),
    addressList(value("sender") ?? from),
    addressList(value("reply-to") ?? from),
    addressList(value("to")),
    addressList(value("cc")),
    addressList(value("bcc")),
    nstring(value("in-reply-to")),
    nstring(value("message-id")),
  ]);
}

function paramList(params: ReadonlyMap<string, string>): Chunk[] {
  if (params.size === 0) return ["NIL"];
  return list([...params].flatMap(([key, value]) => [nstring(key), nstring(value)]));
}

function dispositionList(node: MimeNode): Chunk[] {
  return node.disposition ? list([nstring(node.disposition.main), paramList(node.disposition.params)]) : ["NIL"];
}

function bodyStructure(node: MimeNode): Chunk[] {
  if (node.type === "multipart") {
    const out: Chunk[] = ["("];
    for (const child of node.children) out.push(...bodyStructure(child));
    out.push(" ", ...nstring(node.subtype), " ", ...paramList(node.params), " ", ...dispositionList(node), " NIL NIL)");
    return out;
  }
  const items: Chunk[][] = [
    nstring(node.type),
    nstring(node.subtype),
    paramList(node.params),
    nstring(fieldValue(node.fields, "content-id")),
    nstring(fieldValue(node.fields, "content-description")),
    nstring(node.encoding),
    [String(node.body.length)],
  ];
  if (node.nested) items.push(envelopeOf(node.nested), bodyStructure(node.nested), [String(lineCount(node.body))]);
  else if (node.type === "text") items.push([String(lineCount(node.body))]);
  items.push(["NIL"], dispositionList(node), ["NIL"], ["NIL"]);
  return list(items);
}

function nodeAt(root: MimeNode, path: readonly number[]): MimeNode | null {
  let node = root;
  for (const index of path) {
    const container = node.nested ?? node;
    if (container.children.length > 0) {
      const child = container.children[index - 1];
      if (!child) return null;
      node = child;
    } else if (index === 1) node = container;
    else return null;
  }
  return node;
}

interface SectionRequest {
  label: string;
  peek: boolean;
  path: number[];
  specifier: "" | "HEADER" | "HEADER.FIELDS" | "HEADER.FIELDS.NOT" | "TEXT" | "MIME";
  fields: string[];
  partial: { start: number; length: number | null } | null;
}

function sectionContent(message: StoredMessage, section: SectionRequest): Buffer {
  const root = mimeOf(message);
  if (section.path.length === 0 && section.specifier === "") return message.raw;
  const node = section.path.length === 0 ? root : nodeAt(root, section.path);
  if (!node) return Buffer.alloc(0);
  const target = section.path.length === 0 ? root : (node.nested ?? node);
  switch (section.specifier) {
    case "":
      return node.body;
    case "MIME":
      return node.header;
    case "TEXT":
      return target.body;
    case "HEADER":
      return target.header;
    default: {
      const wanted = new Set(section.fields.map((field) => field.toLowerCase()));
      const keep = section.specifier === "HEADER.FIELDS";
      const lines = target.fields.filter((field) => wanted.has(field.name) === keep).map((field) => field.raw);
      return Buffer.from(`${lines.join("")}\r\n`, "latin1");
    }
  }
}

function partialOf(content: Buffer, partial: SectionRequest["partial"]): Buffer {
  if (!partial) return content;
  const end = partial.length === null ? content.length : partial.start + partial.length;
  return content.subarray(Math.min(partial.start, content.length), Math.min(end, content.length));
}

function imapDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getUTCDate())}-${MONTHS[date.getUTCMonth()]}-${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} +0000`;
}

function parseImapDate(value: string): Date | null {
  const match = /^\s*(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2})\s+([+-])(\d{2})(\d{2}))?\s*$/.exec(
    value,
  );
  if (!match) return null;
  const month = MONTHS.findIndex((name) => name.toLowerCase() === (match[2] ?? "").toLowerCase());
  if (month < 0) return null;
  const utc = Date.UTC(
    Number(match[3]),
    month,
    Number(match[1]),
    Number(match[4] ?? 0),
    Number(match[5] ?? 0),
    Number(match[6] ?? 0),
  );
  const offsetMinutes = (Number(match[8] ?? 0) * 60 + Number(match[9] ?? 0)) * (match[7] === "-" ? -1 : 1);
  return new Date(utc - offsetMinutes * 60_000);
}

function dayNumber(date: Date): number {
  return Math.floor(date.getTime() / DAY_MS);
}

class Folder {
  path: string;
  readonly specialUse: string | null;
  readonly uidValidity: number;
  readonly messages: StoredMessage[] = [];
  readonly #byUid = new Map<number, StoredMessage>();
  uidNext = 1;
  subscribed = true;

  constructor(path: string, specialUse: string | null, uidValidity: number) {
    this.path = path;
    this.specialUse = specialUse;
    this.uidValidity = uidValidity;
  }

  get(uid: number): StoredMessage | undefined {
    return this.#byUid.get(uid);
  }

  add(message: StoredMessage): void {
    this.messages.push(message);
    this.#byUid.set(message.uid, message);
  }

  remove(uids: ReadonlySet<number>): number {
    let removed = 0;
    for (let index = this.messages.length - 1; index >= 0; index--) {
      const message = this.messages[index];
      if (!message || !uids.has(message.uid)) continue;
      this.messages.splice(index, 1);
      this.#byUid.delete(message.uid);
      removed++;
    }
    return removed;
  }

  unseen(): number {
    return this.messages.filter((message) => !message.flags.has("\\Seen")).length;
  }
}

type FolderListener = (folder: Folder) => void;

function normalizePath(path: string): string {
  const trimmed = path.endsWith(DELIMITER) ? path.slice(0, -1) : path;
  if (trimmed.toUpperCase() === INBOX) return INBOX;
  if (trimmed.toUpperCase().startsWith(`${INBOX}${DELIMITER}`)) return `${INBOX}${trimmed.slice(INBOX.length)}`;
  return trimmed;
}

class Mailstore {
  readonly folders = new Map<string, Folder>();
  readonly #listeners = new Set<FolderListener>();
  #modseq = 1;
  #nextValidity: number;

  constructor() {
    this.#nextValidity = Math.floor(Date.now() / 1000);
  }

  folder(path: string): Folder | undefined {
    return this.folders.get(normalizePath(path));
  }

  inbox(): Folder {
    const inbox = this.folders.get(INBOX);
    if (!inbox) throw new Error("the INBOX is missing");
    return inbox;
  }

  create(path: string, specialUse: string | null = null): Folder {
    const normalized = normalizePath(path);
    const parts = normalized.split(DELIMITER);
    for (let depth = 1; depth < parts.length; depth++) {
      const parent = parts.slice(0, depth).join(DELIMITER);
      if (parent && !this.folders.has(parent)) this.#add(parent, null);
    }
    return this.folders.get(normalized) ?? this.#add(normalized, specialUse);
  }

  #add(path: string, specialUse: string | null): Folder {
    const folder = new Folder(path, specialUse, this.#nextValidity++);
    this.folders.set(path, folder);
    return folder;
  }

  children(path: string): Folder[] {
    return [...this.folders.values()].filter((folder) => folder.path.startsWith(`${path}${DELIMITER}`));
  }

  rename(from: Folder, to: string): void {
    const oldPath = from.path;
    const moved = [from, ...this.children(oldPath)];
    for (const folder of moved) this.folders.delete(folder.path);
    for (const folder of moved) {
      folder.path = `${to}${folder.path.slice(oldPath.length)}`;
      this.folders.set(folder.path, folder);
    }
    const parts = to.split(DELIMITER);
    for (let depth = 1; depth < parts.length; depth++) {
      const parent = parts.slice(0, depth).join(DELIMITER);
      if (parent && !this.folders.has(parent)) this.#add(parent, null);
    }
  }

  delete(folder: Folder): void {
    this.folders.delete(folder.path);
  }

  nextModseq(): number {
    this.#modseq += 1;
    return this.#modseq;
  }

  append(folder: Folder, raw: Buffer, flags: Iterable<string>, internalDate: Date): StoredMessage {
    const message: StoredMessage = {
      uid: folder.uidNext,
      raw,
      flags: new Set(flags),
      internalDate,
      modseq: this.nextModseq(),
      mime: null,
      search: null,
    };
    folder.uidNext += 1;
    folder.add(message);
    return message;
  }

  listen(listener: FolderListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  notify(folder: Folder): void {
    for (const listener of [...this.#listeners]) listener(folder);
  }
}

type Token =
  | { kind: "atom"; value: string }
  | { kind: "string"; value: string; bytes: Buffer | null }
  | { kind: "list"; items: Token[] };

type Segment = string | Buffer;

function readQuoted(text: string, start: number): { value: string; end: number } {
  let value = "";
  let index = start + 1;
  while (index < text.length) {
    const character = text[index] ?? "";
    if (character === "\\") {
      value += text[index + 1] ?? "";
      index += 2;
      continue;
    }
    if (character === '"') return { value, end: index + 1 };
    value += character;
    index++;
  }
  throw malformed("Unterminated quoted string");
}

function readAtom(text: string, start: number): { value: string; end: number } {
  let index = start;
  let depth = 0;
  while (index < text.length) {
    const character = text[index] ?? "";
    if (character === "[") depth++;
    else if (character === "]") depth = Math.max(0, depth - 1);
    else if (depth === 0 && (character === " " || character === "(" || character === ")")) break;
    index++;
  }
  return { value: text.slice(start, index), end: index };
}

function tokenize(segments: readonly Segment[]): Token[] {
  const root: Token[] = [];
  const stack: Token[][] = [root];
  const current = () => stack[stack.length - 1] ?? root;
  for (const segment of segments) {
    if (Buffer.isBuffer(segment)) {
      current().push({ kind: "string", value: segment.toString("utf8"), bytes: segment });
      continue;
    }
    let index = 0;
    while (index < segment.length) {
      const character = segment[index];
      if (character === " ") {
        index++;
      } else if (character === "(") {
        const items: Token[] = [];
        current().push({ kind: "list", items });
        stack.push(items);
        index++;
      } else if (character === ")") {
        if (stack.length > 1) stack.pop();
        index++;
      } else if (character === '"') {
        const quoted = readQuoted(segment, index);
        current().push({ kind: "string", value: quoted.value, bytes: null });
        index = quoted.end;
      } else {
        const atom = readAtom(segment, index);
        current().push({ kind: "atom", value: atom.value });
        index = atom.end;
      }
    }
  }
  return root;
}

function textOf(token: Token | undefined): string {
  if (!token || token.kind === "list") throw malformed("Missing argument");
  return token.value;
}

function atomOf(token: Token | undefined): string {
  return token?.kind === "atom" ? token.value.toUpperCase() : "";
}

function listItems(token: Token | undefined): Token[] {
  if (!token) return [];
  return token.kind === "list" ? token.items : [token];
}

function parseSequenceSet(text: string, star: number): (value: number) => boolean {
  if (!/^[\d*:,]+$/.test(text)) throw malformed("Invalid sequence set");
  const ranges = text.split(",").map((part) => {
    const [low, high] = part.split(":").map((value) => (value === "*" ? star : Number(value)));
    const first = low ?? 0;
    const last = high ?? first;
    return [Math.min(first, last), Math.max(first, last)] as const;
  });
  return (value) => ranges.some(([low, high]) => value >= low && value <= high);
}

function parseSection(item: string): SectionRequest | null {
  const match = /^(BODY|BODY\.PEEK|RFC822|RFC822\.HEADER|RFC822\.TEXT)(?:\[(.*)\])?(?:<(\d+)(?:\.(\d+))?>)?$/is.exec(
    item,
  );
  if (!match) return null;
  const command = (match[1] ?? "").toUpperCase();
  if (command === "RFC822") return { label: "RFC822", peek: false, path: [], specifier: "", fields: [], partial: null };
  if (command === "RFC822.HEADER")
    return { label: "RFC822.HEADER", peek: true, path: [], specifier: "HEADER", fields: [], partial: null };
  if (command === "RFC822.TEXT")
    return { label: "RFC822.TEXT", peek: false, path: [], specifier: "TEXT", fields: [], partial: null };
  if (match[2] === undefined) return null;
  const inner = match[2];
  const partial =
    match[3] === undefined
      ? null
      : { start: Number(match[3]), length: match[4] === undefined ? null : Number(match[4]) };
  const fieldsMatch = /^((?:\d+\.)*)(HEADER\.FIELDS(?:\.NOT)?)\s*\((.*)\)$/is.exec(inner);
  const label = (start: number | null) => `BODY[${inner}]${start === null ? "" : `<${start}>`}`;
  const base = { label: label(partial ? partial.start : null), peek: command === "BODY.PEEK", partial };
  if (fieldsMatch) {
    const specifier = (fieldsMatch[2] ?? "").toUpperCase() === "HEADER.FIELDS" ? "HEADER.FIELDS" : "HEADER.FIELDS.NOT";
    return {
      ...base,
      path: (fieldsMatch[1] ?? "").split(".").filter(Boolean).map(Number),
      specifier,
      fields: (fieldsMatch[3] ?? "").split(/\s+/).map(unquote).filter(Boolean),
    };
  }
  const plain = /^((?:\d+)(?:\.\d+)*)?(?:\.?(HEADER|TEXT|MIME))?$/i.exec(inner);
  if (!plain) throw malformed(`Unknown section ${inner}`);
  const specifier = (plain[2] ?? "").toUpperCase();
  const path = (plain[1] ?? "").split(".").filter(Boolean).map(Number);
  if (specifier === "MIME" && path.length === 0) throw malformed("MIME needs a part number");
  return {
    ...base,
    path,
    specifier: specifier === "HEADER" || specifier === "TEXT" || specifier === "MIME" ? specifier : "",
    fields: [],
  };
}

type FetchItem =
  | { kind: "UID" | "FLAGS" | "ENVELOPE" | "BODYSTRUCTURE" | "BODY" | "INTERNALDATE" | "RFC822.SIZE" }
  | { kind: "SECTION"; section: SectionRequest };

const FETCH_MACROS: Readonly<Record<string, readonly string[]>> = {
  ALL: ["FLAGS", "INTERNALDATE", "RFC822.SIZE", "ENVELOPE"],
  FAST: ["FLAGS", "INTERNALDATE", "RFC822.SIZE"],
  FULL: ["FLAGS", "INTERNALDATE", "RFC822.SIZE", "ENVELOPE", "BODY"],
};

function parseFetchItems(token: Token | undefined): FetchItem[] {
  const names = listItems(token).map((item) => textOf(item));
  const expanded = names.flatMap((name) => FETCH_MACROS[name.toUpperCase()] ?? [name]);
  return expanded.map((name): FetchItem => {
    const upper = name.toUpperCase();
    if (
      upper === "UID" ||
      upper === "FLAGS" ||
      upper === "ENVELOPE" ||
      upper === "BODYSTRUCTURE" ||
      upper === "BODY" ||
      upper === "INTERNALDATE" ||
      upper === "RFC822.SIZE"
    )
      return { kind: upper };
    const section = parseSection(name);
    if (!section) throw malformed(`Unsupported FETCH item ${name}`);
    return { kind: "SECTION", section };
  });
}

function flagList(flags: ReadonlySet<string>): string {
  return `(${[...flags].join(" ")})`;
}

interface SearchEntry {
  seq: number;
  message: StoredMessage;
  maxSeq: number;
  maxUid: number;
}

type SearchMatcher = (entry: SearchEntry) => boolean;

function contains(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

function headerMatches(message: StoredMessage, name: string, needle: string): boolean {
  const values = searchIndexOf(message).headers.get(name.toLowerCase()) ?? [];
  return values.some((value) => contains(value, needle));
}

function parseSearchDate(text: string): number {
  const date = parseImapDate(text);
  if (!date) throw malformed(`Invalid search date ${text}`);
  return dayNumber(date);
}

const FLAG_KEYS: Readonly<Record<string, string>> = {
  ANSWERED: "\\Answered",
  DELETED: "\\Deleted",
  DRAFT: "\\Draft",
  FLAGGED: "\\Flagged",
  SEEN: "\\Seen",
};

const HEADER_KEYS: Readonly<Record<string, string>> = {
  BCC: "bcc",
  CC: "cc",
  FROM: "from",
  SUBJECT: "subject",
  TO: "to",
};

class SearchParser {
  readonly #tokens: readonly Token[];
  #index = 0;

  constructor(tokens: readonly Token[]) {
    this.#tokens = tokens;
  }

  all(): SearchMatcher {
    const matchers: SearchMatcher[] = [];
    while (this.#index < this.#tokens.length) matchers.push(this.key());
    return (entry) => matchers.every((matcher) => matcher(entry));
  }

  #next(): Token {
    const token = this.#tokens[this.#index];
    if (!token) throw malformed("Incomplete search");
    this.#index++;
    return token;
  }

  #text(): string {
    return textOf(this.#next());
  }

  key(): SearchMatcher {
    const token = this.#next();
    if (token.kind === "list") return new SearchParser(token.items).all();
    const name = token.value.toUpperCase();
    const flag = FLAG_KEYS[name];
    if (flag) return ({ message }) => message.flags.has(flag);
    const unflag = name.startsWith("UN") ? FLAG_KEYS[name.slice(2)] : undefined;
    if (unflag) return ({ message }) => !message.flags.has(unflag);
    const header = HEADER_KEYS[name];
    if (header) {
      const needle = this.#text();
      return ({ message }) => headerMatches(message, header, needle);
    }
    switch (name) {
      case "ALL":
      case "OLD":
        return () => true;
      case "NEW":
      case "RECENT":
        return () => false;
      case "KEYWORD": {
        const keyword = this.#text();
        return ({ message }) => message.flags.has(keyword);
      }
      case "UNKEYWORD": {
        const keyword = this.#text();
        return ({ message }) => !message.flags.has(keyword);
      }
      case "BODY": {
        const needle = this.#text();
        return ({ message }) => contains(searchIndexOf(message).body, needle);
      }
      case "TEXT": {
        const needle = this.#text();
        return ({ message }) => {
          const index = searchIndexOf(message);
          return (
            contains(index.body, needle) || [...index.headers.values()].flat().some((value) => contains(value, needle))
          );
        };
      }
      case "HEADER": {
        const field = this.#text();
        const needle = this.#text();
        return ({ message }) =>
          needle === ""
            ? searchIndexOf(message).headers.has(field.toLowerCase())
            : headerMatches(message, field, needle);
      }
      case "LARGER": {
        const size = Number(this.#text());
        return ({ message }) => message.raw.length > size;
      }
      case "SMALLER": {
        const size = Number(this.#text());
        return ({ message }) => message.raw.length < size;
      }
      case "UID": {
        const set = this.#text();
        return ({ message, maxUid }) => parseSequenceSet(set, maxUid)(message.uid);
      }
      case "BEFORE":
      case "ON":
      case "SINCE":
        return this.#dateKey(name, (message) => message.internalDate);
      case "SENTBEFORE":
      case "SENTON":
      case "SENTSINCE":
        return this.#dateKey(name.slice(4), (message) => searchIndexOf(message).sentAt);
      case "NOT": {
        const inner = this.key();
        return (entry) => !inner(entry);
      }
      case "OR": {
        const left = this.key();
        const right = this.key();
        return (entry) => left(entry) || right(entry);
      }
      default: {
        if (!/^[\d*:,]+$/.test(name)) throw malformed(`Unsupported search key ${name}`);
        return ({ seq, maxSeq }) => parseSequenceSet(name, maxSeq)(seq);
      }
    }
  }

  #dateKey(kind: string, dateOf: (message: StoredMessage) => Date | null): SearchMatcher {
    const day = parseSearchDate(this.#text());
    return ({ message }) => {
      const date = dateOf(message);
      if (!date) return false;
      const messageDay = dayNumber(date);
      if (kind === "BEFORE") return messageDay < day;
      if (kind === "ON") return messageDay === day;
      return messageDay >= day;
    };
  }
}

function patternMatcher(pattern: string): (path: string) => boolean {
  const source = pattern
    .split("")
    .map((character) => {
      if (character === "*") return ".*";
      if (character === "%") return `[^${DELIMITER}]*`;
      return character.replace(/[.+?^${}()|[\]\\/]/g, "\\$&");
    })
    .join("");
  const exact = new RegExp(`^${source}$`);
  const caseless = new RegExp(`^${source}$`, "i");
  return (path) =>
    exact.test(path) || ((path === INBOX || path.startsWith(`${INBOX}${DELIMITER}`)) && caseless.test(path));
}

function folderOrder(left: Folder, right: Folder): number {
  if (left.path === INBOX) return -1;
  if (right.path === INBOX) return 1;
  return left.path.localeCompare(right.path);
}

function statusItems(folder: Folder, names: readonly string[]): string {
  const values: string[] = [];
  for (const name of names.map((item) => item.toUpperCase())) {
    if (name === "MESSAGES") values.push(`MESSAGES ${folder.messages.length}`);
    else if (name === "RECENT") values.push("RECENT 0");
    else if (name === "UIDNEXT") values.push(`UIDNEXT ${folder.uidNext}`);
    else if (name === "UIDVALIDITY") values.push(`UIDVALIDITY ${folder.uidValidity}`);
    else if (name === "UNSEEN") values.push(`UNSEEN ${folder.unseen()}`);
  }
  return `(${values.join(" ")})`;
}

function decodeSaslPlain(encoded: string): { user: string; pass: string } | null {
  const parts = Buffer.from(encoded, "base64").toString("utf8").split("\u0000");
  if (parts.length !== 3) return null;
  return { user: parts[1] ?? "", pass: parts[2] ?? "" };
}

function uidSetText(uids: readonly number[]): string {
  return uids.join(",");
}

interface Credentials {
  user: string;
  pass: string;
}

function credentialsMatch(credentials: Credentials, user: string, pass: string): boolean {
  return user.toLowerCase() === credentials.user.toLowerCase() && pass === credentials.pass;
}

interface SelectedFolder {
  folder: Folder;
  readOnly: boolean;
  view: number[];
  known: Map<number, number>;
  highestUid: number;
}

interface SessionInfo {
  authenticated: boolean;
  selected: string | null;
  idling: boolean;
}

class ImapConnection {
  readonly #socket: TLSSocket;
  readonly #store: Mailstore;
  readonly #credentials: Credentials;
  #buffer = Buffer.alloc(0);
  #segments: Segment[] = [];
  #literalBytes = -1;
  #continuation: ((line: string) => void) | null = null;
  #authenticated = false;
  #selected: SelectedFolder | null = null;
  #idleTag: string | null = null;
  #closed = false;
  readonly #stopListening: () => void;

  constructor(socket: TLSSocket, store: Mailstore, credentials: Credentials) {
    this.#socket = socket;
    this.#store = store;
    this.#credentials = credentials;
    this.#stopListening = store.listen((folder) => this.#folderChanged(folder));
    socket.on("data", (chunk: Buffer) => this.#receive(chunk));
    socket.on("close", () => this.#close());
    socket.on("error", () => this.#close());
    this.#line(`* OK [CAPABILITY ${this.#capabilities()}] OpenBot fake mail server ready`);
  }

  info(): SessionInfo {
    return {
      authenticated: this.#authenticated,
      selected: this.#selected?.folder.path ?? null,
      idling: this.#idleTag !== null,
    };
  }

  end(): void {
    this.#socket.destroy();
  }

  #close(): void {
    if (this.#closed) return;
    this.#closed = true;
    this.#stopListening();
  }

  #capabilities(): string {
    return [...SERVER_CAPABILITIES, ...(this.#authenticated ? [] : LOGIN_CAPABILITIES)].join(" ");
  }

  #write(chunks: readonly Chunk[]): void {
    if (!this.#closed && !this.#socket.destroyed) this.#socket.write(chunksToBuffer(chunks));
  }

  #line(text: string): void {
    this.#write([`${text}\r\n`]);
  }

  #folderChanged(folder: Folder): void {
    if (this.#idleTag !== null && this.#selected?.folder === folder) this.#sync(true);
  }

  #receive(chunk: Buffer): void {
    this.#buffer = Buffer.concat([this.#buffer, chunk]);
    for (;;) {
      if (this.#literalBytes >= 0) {
        if (this.#buffer.length < this.#literalBytes) return;
        this.#segments.push(Buffer.from(this.#buffer.subarray(0, this.#literalBytes)));
        this.#buffer = this.#buffer.subarray(this.#literalBytes);
        this.#literalBytes = -1;
        continue;
      }
      const end = this.#buffer.indexOf("\r\n");
      if (end < 0) {
        if (this.#buffer.length > MAX_LINE_BYTES) {
          this.#line("* BYE Line too long");
          this.end();
        }
        return;
      }
      const line = this.#buffer.subarray(0, end).toString("utf8");
      this.#buffer = this.#buffer.subarray(end + 2);
      const continuation = this.#continuation;
      if (continuation && this.#segments.length === 0) {
        this.#continuation = null;
        continuation(line);
        continue;
      }
      const literalMatch = /\{(\d+)(\+?)\}$/.exec(line);
      if (literalMatch) {
        const size = Number(literalMatch[1]);
        if (size > MAX_LITERAL_BYTES) {
          this.#line("* BYE Literal too large");
          this.end();
          return;
        }
        this.#segments.push(line.slice(0, literalMatch.index));
        this.#literalBytes = size;
        if (!literalMatch[2]) this.#line("+ Ready for literal data");
        continue;
      }
      this.#segments.push(line);
      const segments = this.#segments;
      this.#segments = [];
      this.#run(segments);
      if (this.#closed) return;
    }
  }

  #run(segments: readonly Segment[]): void {
    let tokens: Token[];
    try {
      tokens = tokenize(segments);
    } catch {
      this.#line("* BAD Could not parse the command");
      return;
    }
    const tag = tokens[0]?.kind === "atom" ? tokens[0].value : "";
    const name = atomOf(tokens[1]);
    if (!tag || !name) {
      this.#line("* BAD Missing tag or command");
      return;
    }
    const byUid = name === "UID";
    const command = byUid ? atomOf(tokens[2]) : name;
    const args = tokens.slice(byUid ? 3 : 2);
    try {
      const completion = this.#execute(tag, command, args, byUid);
      if (completion === null) return;
      this.#sync(byUid || !["FETCH", "STORE", "SEARCH"].includes(command));
      this.#line(`${tag} OK ${completion}`);
    } catch (error) {
      if (error instanceof CommandError) this.#line(`${tag} ${error.status} ${error.message}`);
      else this.#line(`${tag} BAD Server error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  #requireAuthenticated(): void {
    if (!this.#authenticated) throw malformed("Log in first");
  }

  #requireSelected(): SelectedFolder {
    this.#requireAuthenticated();
    if (!this.#selected) throw malformed("Select a mailbox first");
    return this.#selected;
  }

  #requireWritable(): SelectedFolder {
    const selected = this.#requireSelected();
    if (selected.readOnly) throw refuse("[READ-ONLY] Mailbox is read-only");
    return selected;
  }

  #execute(tag: string, command: string, args: Token[], byUid: boolean): string | null {
    if (byUid && !["FETCH", "SEARCH", "STORE", "COPY", "MOVE", "EXPUNGE"].includes(command))
      throw malformed(`UID ${command} is not supported`);
    switch (command) {
      case "CAPABILITY":
        this.#line(`* CAPABILITY ${this.#capabilities()}`);
        return "CAPABILITY completed";
      case "NOOP":
      case "CHECK":
        return `${command} completed`;
      case "LOGOUT":
        this.#line("* BYE Logging out");
        this.#line(`${tag} OK LOGOUT completed`);
        this.#socket.end();
        this.#close();
        return null;
      case "ID":
        this.#line('* ID ("name" "OpenBot fake mail" "version" "1.0")');
        return "ID completed";
      case "STARTTLS":
        throw malformed("TLS is already active");
      case "LOGIN":
        return this.#login(textOf(args[0]), textOf(args[1]));
      case "AUTHENTICATE":
        this.#authenticate(tag, args);
        return null;
      case "ENABLE":
        this.#requireAuthenticated();
        this.#line("* ENABLED");
        return "ENABLE completed";
      case "NAMESPACE":
        this.#requireAuthenticated();
        this.#line(`* NAMESPACE (("" "${DELIMITER}")) NIL NIL`);
        return "NAMESPACE completed";
      case "LIST":
      case "LSUB":
        this.#requireAuthenticated();
        this.#list(command, args);
        return `${command} completed`;
      case "STATUS":
        return this.#status(args);
      case "SELECT":
      case "EXAMINE":
        return this.#select(textOf(args[0]), command === "EXAMINE");
      case "CREATE":
        return this.#create(textOf(args[0]));
      case "DELETE":
        return this.#delete(textOf(args[0]));
      case "RENAME":
        return this.#rename(textOf(args[0]), textOf(args[1]));
      case "SUBSCRIBE":
      case "UNSUBSCRIBE":
        this.#requireAuthenticated();
        this.#subscribe(textOf(args[0]), command === "SUBSCRIBE");
        return `${command} completed`;
      case "APPEND":
        return this.#append(args);
      case "IDLE":
        this.#idle(tag);
        return null;
      case "CLOSE":
        return this.#closeMailbox(true);
      case "UNSELECT":
        return this.#closeMailbox(false);
      case "EXPUNGE":
        return this.#expunge(byUid ? textOf(args[0]) : null);
      case "SEARCH":
        return this.#search(args, byUid);
      case "FETCH":
        return this.#fetch(textOf(args[0]), args[1], byUid);
      case "STORE":
        return this.#storeFlags(textOf(args[0]), textOf(args[1]), args[2], byUid);
      case "COPY":
      case "MOVE":
        return this.#copy(textOf(args[0]), textOf(args[1]), byUid, command === "MOVE");
      default:
        throw malformed(`Unknown command ${command}`);
    }
  }

  #login(user: string, pass: string): string {
    if (this.#authenticated) throw malformed("Already logged in");
    if (!credentialsMatch(this.#credentials, user, pass)) throw refuse("[AUTHENTICATIONFAILED] Invalid credentials");
    this.#authenticated = true;
    return `[CAPABILITY ${this.#capabilities()}] Logged in`;
  }

  #finishAuthentication(tag: string, user: string, pass: string): void {
    if (!credentialsMatch(this.#credentials, user, pass)) {
      this.#line(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`);
      return;
    }
    this.#authenticated = true;
    this.#line(`${tag} OK [CAPABILITY ${this.#capabilities()}] Authenticated`);
  }

  #authenticate(tag: string, args: Token[]): void {
    if (this.#authenticated) throw malformed("Already logged in");
    const mechanism = atomOf(args[0]);
    const initial = args[1] ? textOf(args[1]) : null;
    if (mechanism === "PLAIN") {
      const finish = (encoded: string) => {
        if (encoded === "*") {
          this.#line(`${tag} BAD Authentication canceled`);
          return;
        }
        const decoded = decodeSaslPlain(encoded);
        if (!decoded) this.#line(`${tag} NO [AUTHENTICATIONFAILED] Invalid credentials`);
        else this.#finishAuthentication(tag, decoded.user, decoded.pass);
      };
      if (initial !== null) finish(initial === "=" ? "" : initial);
      else {
        this.#continuation = finish;
        this.#line("+ ");
      }
      return;
    }
    if (mechanism === "LOGIN") {
      const askPassword = (user: string) => {
        this.#continuation = (encoded) => {
          if (encoded === "*") this.#line(`${tag} BAD Authentication canceled`);
          else this.#finishAuthentication(tag, user, Buffer.from(encoded, "base64").toString("utf8"));
        };
        this.#line(`+ ${Buffer.from("Password:").toString("base64")}`);
      };
      if (initial !== null) askPassword(Buffer.from(initial, "base64").toString("utf8"));
      else {
        this.#continuation = (encoded) => {
          if (encoded === "*") this.#line(`${tag} BAD Authentication canceled`);
          else askPassword(Buffer.from(encoded, "base64").toString("utf8"));
        };
        this.#line(`+ ${Buffer.from("Username:").toString("base64")}`);
      }
      return;
    }
    throw refuse("Unsupported authentication mechanism");
  }

  #list(command: "LIST" | "LSUB", args: Token[]): void {
    let index = 0;
    let onlySubscribed = command === "LSUB";
    const selection = args[0];
    if (command === "LIST" && selection?.kind === "list") {
      onlySubscribed = selection.items.some((item) => atomOf(item) === "SUBSCRIBED");
      index = 1;
    }
    const reference = textOf(args[index]);
    const pattern = textOf(args[index + 1]);
    let statusNames: string[] = [];
    let returnSubscribed = false;
    if (atomOf(args[index + 2]) === "RETURN") {
      const options = listItems(args[index + 3]);
      options.forEach((option, position) => {
        const name = atomOf(option);
        if (name === "SUBSCRIBED") returnSubscribed = true;
        if (name === "STATUS") statusNames = listItems(options[position + 1]).map((item) => textOf(item));
      });
    }
    if (pattern === "" && command === "LIST") {
      this.#line(`* LIST (\\Noselect) "${DELIMITER}" ""`);
      return;
    }
    const matches = patternMatcher(`${reference}${pattern}`);
    const folders = [...this.#store.folders.values()].sort(folderOrder);
    for (const folder of folders) {
      if (!matches(folder.path)) continue;
      if (onlySubscribed && !folder.subscribed) continue;
      const flags = [this.#store.children(folder.path).length > 0 ? "\\HasChildren" : "\\HasNoChildren"];
      if (folder.specialUse) flags.push(folder.specialUse);
      if ((returnSubscribed || onlySubscribed) && folder.subscribed && command === "LIST") flags.push("\\Subscribed");
      this.#write([`* ${command} (${flags.join(" ")}) "${DELIMITER}" `, ...nstring(folder.path), "\r\n"]);
      if (statusNames.length > 0)
        this.#write(["* STATUS ", ...nstring(folder.path), ` ${statusItems(folder, statusNames)}\r\n`]);
    }
  }

  #existing(path: string): Folder {
    const folder = this.#store.folder(path);
    if (!folder) throw refuse("[NONEXISTENT] Mailbox does not exist");
    return folder;
  }

  #status(args: Token[]): string {
    this.#requireAuthenticated();
    const folder = this.#existing(textOf(args[0]));
    const names = listItems(args[1]).map((item) => textOf(item));
    this.#write(["* STATUS ", ...nstring(folder.path), ` ${statusItems(folder, names)}\r\n`]);
    return "STATUS completed";
  }

  #select(path: string, readOnly: boolean): string {
    this.#requireAuthenticated();
    this.#selected = null;
    const folder = this.#existing(path);
    const view = folder.messages.map((message) => message.uid);
    this.#selected = {
      folder,
      readOnly,
      view,
      known: new Map(folder.messages.map((message) => [message.uid, message.modseq])),
      highestUid: view.at(-1) ?? 0,
    };
    const keywords = new Set(
      folder.messages.flatMap((message) => [...message.flags]).filter((flag) => !flag.startsWith("\\")),
    );
    const flags = [...SYSTEM_FLAGS, ...keywords].join(" ");
    this.#line(`* FLAGS (${flags})`);
    this.#line(`* OK [PERMANENTFLAGS (${readOnly ? "" : `${flags} \\*`})] Flags permitted`);
    this.#line(`* ${view.length} EXISTS`);
    this.#line("* 0 RECENT");
    const firstUnseen = folder.messages.findIndex((message) => !message.flags.has("\\Seen"));
    if (firstUnseen >= 0) this.#line(`* OK [UNSEEN ${firstUnseen + 1}] First unseen`);
    this.#line(`* OK [UIDVALIDITY ${folder.uidValidity}] UIDs valid`);
    this.#line(`* OK [UIDNEXT ${folder.uidNext}] Predicted next UID`);
    return `[${readOnly ? "READ-ONLY" : "READ-WRITE"}] ${readOnly ? "EXAMINE" : "SELECT"} completed`;
  }

  #create(path: string): string {
    this.#requireAuthenticated();
    const normalized = normalizePath(path);
    if (!normalized) throw malformed("Empty mailbox name");
    if (this.#store.folder(normalized)) throw refuse("[ALREADYEXISTS] Mailbox already exists");
    this.#store.create(normalized);
    return "CREATE completed";
  }

  #delete(path: string): string {
    this.#requireAuthenticated();
    const folder = this.#existing(path);
    if (folder.path === INBOX) throw refuse("[CANNOT] The INBOX can not be deleted");
    if (this.#store.children(folder.path).length > 0) throw refuse("[HASCHILDREN] Mailbox has children");
    this.#store.delete(folder);
    if (this.#selected?.folder === folder) this.#selected = null;
    return "DELETE completed";
  }

  #rename(from: string, to: string): string {
    this.#requireAuthenticated();
    const folder = this.#existing(from);
    if (folder.path === INBOX) throw refuse("[CANNOT] The INBOX can not be renamed here");
    const target = normalizePath(to);
    if (!target) throw malformed("Empty mailbox name");
    if (this.#store.folder(target)) throw refuse("[ALREADYEXISTS] Mailbox already exists");
    if (target.startsWith(`${folder.path}${DELIMITER}`)) throw refuse("[CANNOT] A mailbox can not move into itself");
    this.#store.rename(folder, target);
    return "RENAME completed";
  }

  #subscribe(path: string, subscribed: boolean): void {
    const folder = this.#store.folder(path);
    if (folder) folder.subscribed = subscribed;
  }

  #append(args: Token[]): string {
    this.#requireAuthenticated();
    const path = textOf(args[0]);
    let flags: string[] = [];
    let date = new Date();
    let raw: Buffer | null = null;
    for (const token of args.slice(1)) {
      if (token.kind === "list") flags = token.items.map((item) => textOf(item));
      else if (token.kind === "string" && token.bytes) raw = token.bytes;
      else if (token.kind === "string") date = parseImapDate(token.value) ?? date;
    }
    if (!raw) throw malformed("APPEND needs a message literal");
    const folder = this.#store.folder(path);
    if (!folder) throw refuse("[TRYCREATE] Mailbox does not exist");
    const message = this.#store.append(
      folder,
      raw,
      flags.filter((flag) => flag.toLowerCase() !== "\\recent"),
      date,
    );
    this.#store.notify(folder);
    return `[APPENDUID ${folder.uidValidity} ${message.uid}] APPEND completed`;
  }

  #idle(tag: string): void {
    this.#requireAuthenticated();
    this.#idleTag = tag;
    this.#line("+ idling");
    this.#sync(true);
    this.#continuation = (line) => {
      this.#idleTag = null;
      if (line.trim().toUpperCase() !== "DONE") {
        this.#line(`${tag} BAD Expected DONE`);
        return;
      }
      this.#sync(true);
      this.#line(`${tag} OK IDLE terminated`);
    };
  }

  #closeMailbox(expunge: boolean): string {
    const selected = this.#requireSelected();
    if (expunge && !selected.readOnly) {
      const deleted = new Set(
        selected.folder.messages.filter((message) => message.flags.has("\\Deleted")).map((message) => message.uid),
      );
      if (deleted.size > 0) {
        selected.folder.remove(deleted);
        this.#selected = null;
        this.#store.notify(selected.folder);
      }
    }
    this.#selected = null;
    return expunge ? "CLOSE completed" : "UNSELECT completed";
  }

  #expunge(uidSet: string | null): string {
    const selected = this.#requireWritable();
    const inSet = uidSet === null ? () => true : parseSequenceSet(uidSet, selected.folder.messages.at(-1)?.uid ?? 0);
    const deleted = new Set(
      selected.folder.messages
        .filter((message) => message.flags.has("\\Deleted") && inSet(message.uid))
        .map((message) => message.uid),
    );
    if (deleted.size > 0) {
      selected.folder.remove(deleted);
      this.#store.notify(selected.folder);
    }
    return "EXPUNGE completed";
  }

  #entries(selected: SelectedFolder): SearchEntry[] {
    const maxUid = selected.view.at(-1) ?? 0;
    const entries: SearchEntry[] = [];
    selected.view.forEach((uid, index) => {
      const message = selected.folder.get(uid);
      if (message) entries.push({ seq: index + 1, message, maxSeq: selected.view.length, maxUid });
    });
    return entries;
  }

  #matching(selected: SelectedFolder, set: string, byUid: boolean): SearchEntry[] {
    const entries = this.#entries(selected);
    const inSet = parseSequenceSet(set, byUid ? (selected.view.at(-1) ?? 0) : selected.view.length);
    return entries.filter((entry) => inSet(byUid ? entry.message.uid : entry.seq));
  }

  #search(args: Token[], byUid: boolean): string {
    const selected = this.#requireSelected();
    let keys = args;
    if (atomOf(keys[0]) === "CHARSET") keys = keys.slice(2);
    if (atomOf(keys[0]) === "RETURN") throw malformed("ESEARCH is not supported");
    const matcher = new SearchParser(keys).all();
    const found = this.#entries(selected)
      .filter(matcher)
      .map((entry) => (byUid ? entry.message.uid : entry.seq));
    this.#line(found.length > 0 ? `* SEARCH ${found.join(" ")}` : "* SEARCH");
    return "SEARCH completed";
  }

  #fetch(set: string, itemsToken: Token | undefined, byUid: boolean): string {
    const selected = this.#requireSelected();
    const items = parseFetchItems(itemsToken);
    if (byUid && !items.some((item) => item.kind === "UID")) items.unshift({ kind: "UID" });
    for (const entry of this.#matching(selected, set, byUid)) this.#write(this.#fetchResponse(selected, entry, items));
    return "FETCH completed";
  }

  #fetchResponse(selected: SelectedFolder, entry: SearchEntry, items: readonly FetchItem[]): Chunk[] {
    const { message } = entry;
    const marksSeen = items.some((item) => item.kind === "SECTION" && !item.section.peek);
    let flagsChanged = false;
    if (marksSeen && !selected.readOnly && !message.flags.has("\\Seen")) {
      message.flags.add("\\Seen");
      message.modseq = this.#store.nextModseq();
      selected.known.set(message.uid, message.modseq);
      flagsChanged = true;
    }
    const parts: Chunk[][] = [];
    for (const item of items) {
      switch (item.kind) {
        case "UID":
          parts.push([`UID ${message.uid}`]);
          break;
        case "FLAGS":
          parts.push([`FLAGS ${flagList(message.flags)}`]);
          break;
        case "INTERNALDATE":
          parts.push([`INTERNALDATE "${imapDate(message.internalDate)}"`]);
          break;
        case "RFC822.SIZE":
          parts.push([`RFC822.SIZE ${message.raw.length}`]);
          break;
        case "ENVELOPE":
          parts.push(["ENVELOPE ", ...envelopeOf(mimeOf(message))]);
          break;
        case "BODYSTRUCTURE":
        case "BODY":
          parts.push([`${item.kind} `, ...bodyStructure(mimeOf(message))]);
          break;
        case "SECTION": {
          const content = partialOf(sectionContent(message, item.section), item.section.partial);
          parts.push([`${item.section.label} `, ...literal(content)]);
          break;
        }
      }
    }
    if (flagsChanged && !items.some((item) => item.kind === "FLAGS")) parts.push([`FLAGS ${flagList(message.flags)}`]);
    const body: Chunk[] = [];
    parts.forEach((part, index) => {
      if (index > 0) body.push(" ");
      body.push(...part);
    });
    if (flagsChanged) this.#store.notify(selected.folder);
    return [`* ${entry.seq} FETCH (`, ...body, ")\r\n"];
  }

  #storeFlags(set: string, operation: string, flagsToken: Token | undefined, byUid: boolean): string {
    const selected = this.#requireWritable();
    const match = /^([+-]?)FLAGS(\.SILENT)?$/i.exec(operation);
    if (!match) throw malformed(`Unsupported STORE operation ${operation}`);
    const mode = match[1] ?? "";
    const silent = Boolean(match[2]);
    const flags = listItems(flagsToken)
      .map((item) => textOf(item))
      .filter((flag) => flag.toLowerCase() !== "\\recent");
    let changed = false;
    for (const entry of this.#matching(selected, set, byUid)) {
      const { message } = entry;
      const before = flagList(message.flags);
      if (mode === "+") for (const flag of flags) message.flags.add(flag);
      else if (mode === "-") for (const flag of flags) message.flags.delete(flag);
      else {
        message.flags.clear();
        for (const flag of flags) message.flags.add(flag);
      }
      if (flagList(message.flags) !== before) {
        message.modseq = this.#store.nextModseq();
        changed = true;
      }
      selected.known.set(message.uid, message.modseq);
      if (!silent)
        this.#line(`* ${entry.seq} FETCH (${byUid ? `UID ${message.uid} ` : ""}FLAGS ${flagList(message.flags)})`);
    }
    if (changed) this.#store.notify(selected.folder);
    return "STORE completed";
  }

  #copy(set: string, destinationPath: string, byUid: boolean, move: boolean): string {
    const selected = move ? this.#requireWritable() : this.#requireSelected();
    const destination = this.#store.folder(destinationPath);
    if (!destination) throw refuse("[TRYCREATE] Mailbox does not exist");
    const entries = this.#matching(selected, set, byUid);
    if (entries.length === 0) return `${move ? "MOVE" : "COPY"} completed`;
    const sourceUids: number[] = [];
    const targetUids: number[] = [];
    for (const { message } of entries) {
      const copy = this.#store.append(destination, message.raw, message.flags, message.internalDate);
      sourceUids.push(message.uid);
      targetUids.push(copy.uid);
    }
    this.#store.notify(destination);
    const copyUid = `[COPYUID ${destination.uidValidity} ${uidSetText(sourceUids)} ${uidSetText(targetUids)}]`;
    if (!move) return `${copyUid} COPY completed`;
    this.#line(`* OK ${copyUid} Moved`);
    if (destination !== selected.folder) {
      selected.folder.remove(new Set(sourceUids));
      this.#store.notify(selected.folder);
    }
    return "MOVE completed";
  }

  #sync(allowExpunge: boolean): void {
    const selected = this.#selected;
    if (!selected) return;
    const { folder } = selected;
    if (allowExpunge) {
      for (let index = selected.view.length - 1; index >= 0; index--) {
        const uid = selected.view[index];
        if (uid === undefined || folder.get(uid)) continue;
        this.#line(`* ${index + 1} EXPUNGE`);
        selected.view.splice(index, 1);
        selected.known.delete(uid);
      }
    }
    const added = folder.messages.filter((message) => message.uid > selected.highestUid);
    for (const message of added) {
      selected.view.push(message.uid);
      selected.known.set(message.uid, message.modseq);
      selected.highestUid = message.uid;
    }
    if (added.length > 0) this.#line(`* ${selected.view.length} EXISTS`);
    selected.view.forEach((uid, index) => {
      const message = folder.get(uid);
      if (!message || message.modseq <= (selected.known.get(uid) ?? 0)) return;
      selected.known.set(uid, message.modseq);
      this.#line(`* ${index + 1} FETCH (UID ${uid} FLAGS ${flagList(message.flags)})`);
    });
  }
}

interface SmtpDelivery {
  mailFrom: string;
  recipients: string[];
  bytes: number;
  deliveredToInbox: boolean;
  at: string;
}

function angleAddress(argument: string): string {
  const match = /<([^>]*)>/.exec(argument);
  return (match ? (match[1] ?? "") : (argument.split(/\s+/)[0] ?? "")).trim();
}

function unstuffDots(data: Buffer): Buffer {
  const text = data.toString("latin1");
  return Buffer.from(text.replace(/(^|\r\n)\.\./g, "$1."), "latin1");
}

function handleSmtp(socket: TLSSocket, store: Mailstore, credentials: Credentials, deliveries: SmtpDelivery[]): void {
  let buffer = Buffer.alloc(0);
  let authenticated = false;
  let mailFrom: string | null = null;
  let recipients: string[] = [];
  let inData = false;
  let continuation: ((line: string) => void) | null = null;
  const reply = (text: string) => {
    if (!socket.destroyed) socket.write(`${text}\r\n`);
  };
  const reset = () => {
    mailFrom = null;
    recipients = [];
  };
  const finishAuth = (user: string, pass: string) => {
    authenticated = credentialsMatch(credentials, user, pass);
    reply(authenticated ? "235 2.7.0 Authentication successful" : "535 5.7.8 Authentication credentials invalid");
  };
  const deliver = (data: Buffer) => {
    const toSelf = recipients.some((recipient) => recipient.toLowerCase() === credentials.user.toLowerCase());
    if (toSelf) {
      const trace = Buffer.from(`Delivered-To: ${credentials.user}\r\nReturn-Path: <${mailFrom ?? ""}>\r\n`, "utf8");
      const inbox = store.inbox();
      store.append(inbox, Buffer.concat([trace, data]), [], new Date());
      store.notify(inbox);
    }
    deliveries.push({
      mailFrom: mailFrom ?? "",
      recipients: [...recipients],
      bytes: data.length,
      deliveredToInbox: toSelf,
      at: new Date().toISOString(),
    });
    if (deliveries.length > RECENT_SMTP_DELIVERIES) deliveries.shift();
    reset();
    reply(`250 2.0.0 Ok: queued as ${randomBytes(6).toString("hex")}`);
  };
  const command = (line: string) => {
    const space = line.indexOf(" ");
    const verb = (space < 0 ? line : line.slice(0, space)).toUpperCase();
    const argument = space < 0 ? "" : line.slice(space + 1).trim();
    switch (verb) {
      case "EHLO":
        reply(
          `250-${HOST} Hello\r\n250-SIZE ${MAX_LITERAL_BYTES}\r\n250-8BITMIME\r\n250-SMTPUTF8\r\n250 AUTH PLAIN LOGIN`,
        );
        return;
      case "HELO":
        reply(`250 ${HOST} Hello`);
        return;
      case "AUTH": {
        const [mechanism = "", initial] = argument.split(/\s+/);
        if (authenticated) reply("503 5.5.1 Already authenticated");
        else if (mechanism.toUpperCase() === "PLAIN") {
          const finish = (encoded: string) => {
            const decoded = decodeSaslPlain(encoded);
            if (decoded) finishAuth(decoded.user, decoded.pass);
            else reply("535 5.7.8 Authentication credentials invalid");
          };
          if (initial) finish(initial);
          else {
            continuation = finish;
            reply("334 ");
          }
        } else if (mechanism.toUpperCase() === "LOGIN") {
          const askPassword = (user: string) => {
            continuation = (encoded) => finishAuth(user, Buffer.from(encoded, "base64").toString("utf8"));
            reply(`334 ${Buffer.from("Password:").toString("base64")}`);
          };
          if (initial) askPassword(Buffer.from(initial, "base64").toString("utf8"));
          else {
            continuation = (encoded) => askPassword(Buffer.from(encoded, "base64").toString("utf8"));
            reply(`334 ${Buffer.from("Username:").toString("base64")}`);
          }
        } else reply("504 5.5.4 Unrecognized authentication type");
        return;
      }
      case "MAIL":
        if (!authenticated) reply("530 5.7.0 Authentication required");
        else {
          reset();
          mailFrom = angleAddress(argument.replace(/^FROM:/i, ""));
          reply("250 2.1.0 Ok");
        }
        return;
      case "RCPT":
        if (mailFrom === null) reply("503 5.5.1 Need MAIL command");
        else {
          recipients.push(angleAddress(argument.replace(/^TO:/i, "")));
          reply("250 2.1.5 Ok");
        }
        return;
      case "DATA":
        if (recipients.length === 0) reply("503 5.5.1 Need RCPT command");
        else {
          inData = true;
          reply("354 End data with <CR><LF>.<CR><LF>");
        }
        return;
      case "RSET":
        reset();
        reply("250 2.0.0 Ok");
        return;
      case "NOOP":
        reply("250 2.0.0 Ok");
        return;
      case "QUIT":
        reply("221 2.0.0 Bye");
        socket.end();
        return;
      default:
        reply("502 5.5.2 Command not recognized");
    }
  };
  reply(`220 ${HOST} ESMTP OpenBot fake mail`);
  socket.on("data", (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      if (inData) {
        if (buffer.subarray(0, 3).toString("latin1") === ".\r\n") {
          buffer = buffer.subarray(3);
          inData = false;
          deliver(Buffer.alloc(0));
          continue;
        }
        const end = buffer.indexOf("\r\n.\r\n");
        if (end < 0) {
          if (buffer.length > MAX_LITERAL_BYTES) {
            reply("552 5.3.4 Message too big");
            socket.destroy();
          }
          return;
        }
        const data = unstuffDots(buffer.subarray(0, end + 2));
        buffer = buffer.subarray(end + 5);
        inData = false;
        deliver(data);
        continue;
      }
      const end = buffer.indexOf("\r\n");
      if (end < 0) {
        if (buffer.length > MAX_LINE_BYTES) socket.destroy();
        return;
      }
      const line = buffer.subarray(0, end).toString("utf8");
      buffer = buffer.subarray(end + 2);
      const pending = continuation;
      if (pending) {
        continuation = null;
        if (line === "*") reply("501 5.7.0 Authentication canceled");
        else pending(line);
        continue;
      }
      command(line);
    }
  });
  socket.on("error", () => undefined);
}

function selfSignedCertificate(): { key: Buffer; cert: Buffer } {
  const directory = mkdtempSync(join(tmpdir(), "openbot-fake-mail-"));
  try {
    const keyPath = join(directory, "key.pem");
    const certPath = join(directory, "cert.pem");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        keyPath,
        "-out",
        certPath,
        "-days",
        "30",
        "-subj",
        "/CN=127.0.0.1",
      ],
      { stdio: "ignore" },
    );
    return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function invoicePdf(): Buffer {
  const content =
    "BT /F1 18 Tf 72 770 Td (Invoice INV-2026-114) Tj 0 -28 Td /F1 12 Tf (Cloudstack Hosting: 3 x Small VPS, EUR 42.00) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

const PEOPLE = {
  jonas: { name: "Jonas Weber", address: "jonas@fieldnotes.test" },
  lea: { name: "Lea Martin", address: "lea@buildingsmall.test" },
  priya: { name: "Priya Raman", address: "priya@lumenworks.test" },
  marco: { name: "Marco Silva", address: "marco@harborline.test" },
  sofia: { name: "Sofia Lindqvist", address: "sofia@nordpaper.test" },
  daniel: { name: "Daniel Okafor", address: "daniel@okafor-legal.test" },
  billing: { name: "Cloudstack Billing", address: "billing@cloudstack.test" },
  emma: { name: "Emma Brooks", address: "emma@northwind.test" },
  tomas: { name: "Tomas Herrera", address: "tomas@greenbyte.test" },
  hana: { name: "Hana Sato", address: "hana@kumo-design.test" },
  ledger: { name: "The Weekly Ledger", address: "news@ledger-weekly.test" },
  carlos: { name: "Carlos Mendes", address: "carlos@mendes-studio.test" },
  prizes: { name: "Lucky Deals", address: "prizes@lucky-deals.test" },
} satisfies Record<string, Person>;

type Sender = keyof typeof PEOPLE | "me";

interface SeedSpec {
  id: string;
  folder: string;
  from: Sender;
  to?: Sender[];
  cc?: Sender[];
  subject: string;
  text?: string;
  html?: string;
  hours: number;
  flags?: string[];
  parent?: string;
  pdf?: boolean;
}

const UNREAD: string[] = [];
const SEEN = ["\\Seen"];
const SEEN_FLAGGED = ["\\Seen", "\\Flagged"];
const UNREAD_FLAGGED = ["\\Flagged"];
const DRAFT = ["\\Draft", "\\Seen"];

const NEWSLETTER_HTML = `<!doctype html><html><body style="font-family: Georgia, serif; color: #1d2733;">
<h1 style="font-size: 22px;">The Weekly Ledger</h1>
<p>Five numbers that moved this week:</p>
<ol>
<li><strong>4.2%</strong> growth in small business lending.</li>
<li><strong>18 days</strong> average time to get paid on an invoice.</li>
<li><strong>EUR 1.09</strong> for one US dollar on Friday.</li>
<li><strong>61%</strong> of teams now work in a hybrid model.</li>
<li><strong>3</strong> new rules for electronic invoices next year.</li>
</ol>
<p><a href="https://ledger-weekly.test/issue/50">Read the full issue</a></p>
<p style="font-size: 12px; color: #6b7785;">You get this email because you subscribed at ledger-weekly.test.</p>
</body></html>`;

const SEEDS: SeedSpec[] = [
  {
    id: "q1-1",
    folder: INBOX,
    from: "jonas",
    subject: "Q1 campaign brief",
    hours: 236,
    flags: SEEN,
    text: "Hi Anna,\n\nHere are my first thoughts on the Q1 campaign. The main goal is 20 percent more trial sign-ups. Can we talk on Tuesday?\n\nJonas",
  },
  {
    id: "q1-2",
    folder: "Sent",
    from: "me",
    to: ["jonas"],
    subject: "Re: Q1 campaign brief",
    hours: 234,
    flags: SEEN,
    parent: "q1-1",
    text: "Hi Jonas,\n\nTuesday at 10 works for me. I will bring the numbers from December.\n\nAnna",
  },
  {
    id: "q1-3",
    folder: INBOX,
    from: "jonas",
    cc: ["lea"],
    subject: "Re: Q1 campaign brief",
    hours: 210,
    flags: SEEN,
    parent: "q1-2",
    text: "Great. I added Lea to this thread, she will run the paid channels.\n\nJonas",
  },
  {
    id: "q1-4",
    folder: INBOX,
    from: "lea",
    to: ["me", "jonas"],
    subject: "Re: Q1 campaign brief",
    hours: 207,
    flags: SEEN_FLAGGED,
    parent: "q1-3",
    text: "Thanks Jonas. Anna, can you share the December report before the call?\n\nLea",
  },
  {
    id: "news-old",
    folder: INBOX,
    from: "ledger",
    subject: "The Weekly Ledger: why invoices get paid late",
    hours: 203,
    flags: SEEN,
    text: "This week: why invoices get paid late, and three ways to fix it.\n\nRead online at https://ledger-weekly.test/issue/49",
  },
  {
    id: "workshop",
    folder: INBOX,
    from: "priya",
    subject: "Workshop agenda for next week",
    hours: 200,
    flags: SEEN,
    text: "Hi Anna,\n\nThe agenda for the design workshop: 9:00 goals, 10:30 user interviews, 13:00 sketching, 15:00 review.\n\nPriya",
  },
  {
    id: "shipping",
    folder: INBOX,
    from: "marco",
    subject: "Shipping update for order 4471",
    hours: 185,
    flags: SEEN,
    text: "Order 4471 left our warehouse this morning. The tracking number is HL-4471-889.\n\nMarco",
  },
  {
    id: "samples",
    folder: INBOX,
    from: "sofia",
    subject: "Paper samples are on the way",
    hours: 170,
    flags: SEEN,
    text: "Hi Anna,\n\nI sent you six paper samples. The matte 170 g is my favourite for the brochure.\n\nSofia",
  },
  {
    id: "proposal",
    folder: "Sent",
    from: "me",
    to: ["sofia"],
    subject: "Proposal for Nordpaper",
    hours: 160,
    flags: SEEN,
    text: "Hi Sofia,\n\nAs promised, a short proposal: we print 2,000 brochures in March and 2,000 in June.\n\nAnna",
  },
  {
    id: "om-1",
    folder: INBOX,
    from: "emma",
    subject: "Office move on Friday",
    hours: 150,
    flags: SEEN,
    text: "Hi all,\n\nWe move to the third floor on Friday. Please pack your desk on Thursday afternoon.\n\nEmma",
  },
  {
    id: "om-2",
    folder: "Sent",
    from: "me",
    to: ["emma"],
    subject: "Re: Office move on Friday",
    hours: 140,
    flags: SEEN,
    parent: "om-1",
    text: "Thanks Emma. Who takes the large screens?\n\nAnna",
  },
  {
    id: "om-3",
    folder: INBOX,
    from: "emma",
    subject: "Re: Office move on Friday",
    hours: 128,
    flags: SEEN,
    parent: "om-2",
    text: "The movers take them. Label each screen with your name.\n\nEmma",
  },
  {
    id: "om-4",
    folder: INBOX,
    from: "marco",
    to: ["me", "emma"],
    subject: "Re: Office move on Friday",
    hours: 120,
    flags: SEEN,
    parent: "om-3",
    text: "I can help with the screens on Friday morning.\n\nMarco",
  },
  {
    id: "migration",
    folder: INBOX,
    from: "tomas",
    subject: "Server migration checklist",
    hours: 118,
    flags: SEEN,
    text: "Hi Anna,\n\nThe checklist for the migration: backups, DNS TTL to 300, new firewall rules, smoke tests.\n\nTomas",
  },
  {
    id: "slides",
    folder: INBOX,
    from: "priya",
    subject: "Slides from the workshop",
    hours: 100,
    flags: SEEN,
    text: "The slides from the workshop are in the shared folder now.\n\nPriya",
  },
  {
    id: "invoice",
    folder: INBOX,
    from: "billing",
    subject: "Invoice INV-2026-114",
    hours: 96,
    flags: UNREAD_FLAGGED,
    pdf: true,
    text: "Hello,\n\nYour invoice INV-2026-114 for December is attached. Amount due: EUR 42.00, payable within 14 days.\n\nCloudstack Billing",
  },
  {
    id: "lg-1",
    folder: INBOX,
    from: "hana",
    subject: "Logo concepts round 2",
    hours: 90,
    flags: SEEN,
    text: "Hi Anna,\n\nRound 2 has three concepts: the wave, the north star and the plain wordmark.\n\nHana",
  },
  {
    id: "lg-2",
    folder: INBOX,
    from: "carlos",
    to: ["hana", "me"],
    subject: "Re: Logo concepts round 2",
    hours: 88,
    flags: SEEN,
    parent: "lg-1",
    text: "The north star looks strongest to me, also at small sizes.\n\nCarlos",
  },
  {
    id: "lunch",
    folder: INBOX,
    from: "jonas",
    subject: "Lunch next week?",
    hours: 80,
    flags: SEEN,
    text: "Do you have time for lunch on Wednesday or Thursday?\n\nJonas",
  },
  {
    id: "quote",
    folder: INBOX,
    from: "sofia",
    subject: "Quote for 2,000 brochures",
    hours: 76,
    flags: SEEN,
    text: "Hi Anna,\n\nThe quote for 2,000 brochures on matte 170 g is EUR 1,480 including delivery.\n\nSofia",
  },
  {
    id: "ct-1",
    folder: INBOX,
    from: "daniel",
    subject: "Contract draft for review",
    hours: 72,
    flags: SEEN,
    text: "Dear Anna,\n\nPlease review the contract draft. Section 4 about the notice period is new.\n\nDaniel Okafor",
  },
  {
    id: "ct-2",
    folder: "Sent",
    from: "me",
    to: ["daniel"],
    subject: "Re: Contract draft for review",
    hours: 66,
    flags: SEEN,
    parent: "ct-1",
    text: "Dear Daniel,\n\nThanks. Can we make the notice period two months instead of three?\n\nAnna",
  },
  {
    id: "lg-3",
    folder: INBOX,
    from: "hana",
    to: ["me", "carlos"],
    subject: "Re: Logo concepts round 2",
    hours: 60,
    parent: "lg-2",
    text: "Agreed. I will refine the north star and send the final files this week.\n\nHana",
  },
  {
    id: "customs",
    folder: INBOX,
    from: "marco",
    subject: "Customs form needs a signature",
    hours: 54,
    flags: SEEN_FLAGGED,
    text: "Hi Anna,\n\nThe customs form for order 4471 needs your signature before Monday.\n\nMarco",
  },
  {
    id: "maintenance",
    folder: INBOX,
    from: "tomas",
    subject: "Maintenance window on Sunday",
    hours: 50,
    flags: SEEN,
    text: "We patch the database servers on Sunday from 02:00 to 04:00 CET.\n\nTomas",
  },
  {
    id: "payment",
    folder: INBOX,
    from: "billing",
    subject: "Your payment was received",
    hours: 45,
    flags: SEEN,
    text: "Thank you. We received your payment of EUR 39.00 for invoice INV-2026-101.\n\nCloudstack Billing",
  },
  {
    id: "review",
    folder: INBOX,
    from: "emma",
    subject: "Quarterly review slides",
    hours: 40,
    flags: SEEN,
    text: "Hi Anna,\n\nCan you add two slides about the campaign results to the quarterly review?\n\nEmma",
  },
  {
    id: "adspend",
    folder: INBOX,
    from: "lea",
    subject: "Ad spend report, week 50",
    hours: 36,
    flags: SEEN,
    text: "Spend this week: EUR 2,310. Cost per sign-up went down from EUR 14 to EUR 11.\n\nLea",
  },
  {
    id: "photos",
    folder: INBOX,
    from: "carlos",
    subject: "Photos from the shoot",
    hours: 33,
    flags: SEEN,
    text: "The edited photos from the office shoot are ready. I picked the best 24.\n\nCarlos",
  },
  {
    id: "ct-3",
    folder: INBOX,
    from: "daniel",
    subject: "Re: Contract draft for review",
    hours: 30,
    flags: UNREAD_FLAGGED,
    parent: "ct-2",
    text: "Dear Anna,\n\nThe other party accepts two months. I updated section 4. Please confirm and I will send the final version.\n\nDaniel Okafor",
  },
  {
    id: "palette",
    folder: INBOX,
    from: "hana",
    subject: "Color palette options",
    hours: 28,
    text: "Two palettes for the new logo: deep navy with coral, or forest green with sand.\n\nHana",
  },
  {
    id: "api-1",
    folder: INBOX,
    from: "priya",
    subject: "Quick question about the API limits",
    hours: 26,
    text: "Hi Anna,\n\nIs the limit 100 requests per minute per key or per account?\n\nPriya",
  },
  {
    id: "news-new",
    folder: INBOX,
    from: "ledger",
    subject: "The Weekly Ledger: five numbers that moved this week",
    hours: 20,
    html: NEWSLETTER_HTML,
  },
  {
    id: "landing",
    folder: INBOX,
    from: "jonas",
    subject: "Landing page copy, second pass",
    hours: 18,
    text: "I shortened the hero text and moved the pricing table up. Feedback welcome.\n\nJonas",
  },
  {
    id: "nda",
    folder: INBOX,
    from: "daniel",
    subject: "NDA signed",
    hours: 15,
    flags: SEEN,
    text: "Dear Anna,\n\nBoth parties signed the NDA. A copy is in your client folder.\n\nDaniel Okafor",
  },
  {
    id: "delivery",
    folder: INBOX,
    from: "sofia",
    subject: "Delivery date for the paper order",
    hours: 12,
    text: "The paper order arrives on the 22nd. Is someone at the office that day?\n\nSofia",
  },
  {
    id: "backups",
    folder: INBOX,
    from: "tomas",
    subject: "Backups are green again",
    hours: 10,
    flags: SEEN,
    text: "All nightly backups ran without errors since Tuesday.\n\nTomas",
  },
  {
    id: "pickup",
    folder: INBOX,
    from: "marco",
    subject: "Pickup tomorrow at 9",
    hours: 8,
    flags: UNREAD_FLAGGED,
    text: "The courier picks up the samples tomorrow at 9. Please leave them at the front desk.\n\nMarco",
  },
  {
    id: "offsite-poll",
    folder: INBOX,
    from: "emma",
    subject: "Team offsite poll",
    hours: 6,
    text: "Please vote for the offsite date by Friday: March 5, March 12 or March 19.\n\nEmma",
  },
  {
    id: "budget",
    folder: INBOX,
    from: "lea",
    subject: "Budget sign-off needed",
    hours: 4,
    text: "Anna, I need your sign-off for the January ad budget of EUR 9,000 today.\n\nLea",
  },
  {
    id: "shoot-invoice",
    folder: INBOX,
    from: "carlos",
    subject: "Invoice for the shoot",
    hours: 3,
    text: "My invoice for the office shoot is EUR 850. Bank details are on the website.\n\nCarlos",
  },
  {
    id: "api-2",
    folder: INBOX,
    from: "priya",
    subject: "Re: Quick question about the API limits",
    hours: 2,
    parent: "api-1",
    text: "One more detail: we send about 40 requests per minute at peak.\n\nPriya",
  },
  {
    id: "final-logo",
    folder: INBOX,
    from: "hana",
    subject: "Final logo files",
    hours: 1.5,
    text: "The final logo files are ready: SVG, PNG and a one-page usage guide.\n\nHana",
  },
  {
    id: "call-moved",
    folder: INBOX,
    from: "jonas",
    subject: "Call moved to 3 pm",
    hours: 0.5,
    text: "Our call today is at 3 pm instead of 2 pm. Same link.\n\nJonas",
  },
  {
    id: "archive-1",
    folder: "Archive",
    from: "billing",
    subject: "Welcome to Cloudstack",
    hours: 236,
    flags: SEEN,
    text: "Your Cloudstack account is ready. Your first three servers are free for 30 days.",
  },
  {
    id: "archive-2",
    folder: "Archive",
    from: "priya",
    subject: "Notes from the kickoff",
    hours: 228,
    flags: SEEN,
    text: "The notes from the kickoff are below. Owners: Anna for content, Priya for research.",
  },
  {
    id: "archive-3",
    folder: "Archive",
    from: "jonas",
    subject: "Old campaign assets",
    hours: 225,
    flags: SEEN,
    text: "I moved the old campaign assets to the archive drive.",
  },
  {
    id: "clients-1",
    folder: "Clients",
    from: "sofia",
    subject: "Nordpaper: yearly contract",
    hours: 220,
    flags: SEEN,
    text: "Hi Anna,\n\nWe are happy to sign the yearly contract. Please send the final terms.\n\nSofia",
  },
  {
    id: "clients-2",
    folder: "Clients",
    from: "tomas",
    subject: "Greenbyte kickoff notes",
    hours: 215,
    flags: SEEN,
    text: "Kickoff notes: two sprints, weekly demo on Thursday, Tomas is the contact person.",
  },
  {
    id: "paid-1",
    folder: "Clients/Paid",
    from: "sofia",
    subject: "Payment sent for invoice NW-2026-031",
    hours: 140,
    flags: SEEN,
    text: "We paid invoice NW-2026-031 today. Thank you for the quick work.\n\nSofia",
  },
  {
    id: "paid-2",
    folder: "Clients/Paid",
    from: "tomas",
    subject: "Greenbyte paid invoice NW-2026-029",
    hours: 130,
    flags: SEEN,
    text: "Invoice NW-2026-029 is paid. The receipt is attached to our portal.\n\nTomas",
  },
  {
    id: "trash-1",
    folder: "Trash",
    from: "marco",
    subject: "Old shipping label",
    hours: 200,
    flags: SEEN,
    text: "Please ignore the old shipping label, I sent a new one.",
  },
  {
    id: "junk-1",
    folder: "Junk",
    from: "prizes",
    subject: "You won a free cruise!!!",
    hours: 60,
    text: "Click now to claim your free cruise. Offer ends today.",
  },
  {
    id: "draft-new",
    folder: "Drafts",
    from: "me",
    to: ["emma"],
    subject: "Team offsite ideas",
    hours: 5,
    flags: DRAFT,
    text: "Hi Emma,\n\nSome ideas for the offsite: a boat trip, a cooking class, or a short hike.",
  },
  {
    id: "draft-reply",
    folder: "Drafts",
    from: "me",
    to: ["daniel"],
    subject: "Re: Contract draft for review",
    hours: 20,
    flags: DRAFT,
    parent: "ct-3",
    text: "Dear Daniel,\n\nTwo months is fine. Please send",
  },
];

const SEED_FOLDERS: readonly [string, string | null][] = [
  [INBOX, null],
  ["Sent", "\\Sent"],
  ["Drafts", "\\Drafts"],
  ["Archive", "\\Archive"],
  ["Trash", "\\Trash"],
  ["Junk", "\\Junk"],
  ["Clients", null],
  ["Clients/Paid", null],
];

function domainOf(address: string): string {
  return address.slice(address.lastIndexOf("@") + 1);
}

function mailAddress(person: Person): Mail.Address {
  return { name: person.name, address: person.address };
}

async function seed(store: Mailstore, user: string): Promise<void> {
  for (const [path, specialUse] of SEED_FOLDERS) store.create(path, specialUse);
  const me: Person = { name: ACCOUNT_NAME, address: user };
  const personOf = (sender: Sender): Person => (sender === "me" ? me : PEOPLE[sender]);
  const threads = new Map<string, { messageId: string; references: string[] }>();
  const now = Date.now();
  const pdf = invoicePdf();
  for (const spec of SEEDS) {
    const from = personOf(spec.from);
    const messageId = `<${spec.id}@${domainOf(from.address)}>`;
    const parent = spec.parent ? threads.get(spec.parent) : undefined;
    const references = parent ? [...parent.references, parent.messageId] : [];
    threads.set(spec.id, { messageId, references });
    const date = new Date(now - spec.hours * HOUR_MS);
    const options: Mail.Options = {
      from: mailAddress(from),
      to: (spec.to ?? ["me"]).map((sender) => mailAddress(personOf(sender))),
      ...(spec.cc ? { cc: spec.cc.map((sender) => mailAddress(personOf(sender))) } : {}),
      subject: spec.subject,
      date,
      messageId,
      ...(spec.text ? { text: spec.text } : {}),
      ...(spec.html ? { html: spec.html } : {}),
      ...(parent ? { inReplyTo: parent.messageId, references } : {}),
      ...(spec.pdf
        ? { attachments: [{ filename: "INV-2026-114.pdf", content: pdf, contentType: "application/pdf" }] }
        : {}),
    };
    const raw = await new MailComposer(options).compile().build();
    const folder = store.folder(spec.folder);
    if (!folder) throw new Error(`the seed folder ${spec.folder} is missing`);
    store.append(folder, raw, spec.flags ?? UNREAD, date);
  }
}

interface FolderState {
  path: string;
  specialUse: string | null;
  messages: number;
  unread: number;
  flagged: number;
  uidValidity: number;
  uidNext: number;
  subscribed: boolean;
}

type ControlReply =
  | { ok: true; folder: string; uid: number; messageId: string }
  | { ok: false; error: string }
  | { user: string; folders: FolderState[]; sessions: SessionInfo[]; smtpDeliveries: SmtpDelivery[] };

interface DeliverRequest {
  from: string | null;
  subject: string | null;
  text: string | null;
}

function stringField(fields: ReadonlyMap<string, unknown>, key: string): string | null {
  const entry = fields.get(key);
  if (entry === undefined || entry === null) return null;
  if (typeof entry !== "string") throw new Error(`${key} must be a string`);
  return entry;
}

function isJsonObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDeliverRequest(body: string): DeliverRequest {
  if (!body.trim()) return { from: null, subject: null, text: null };
  const parsed = JSON.parse(body);
  if (!isJsonObject(parsed)) throw new Error("the body must be a JSON object");
  const fields = new Map<string, unknown>(Object.entries(parsed));
  return {
    from: stringField(fields, "from"),
    subject: stringField(fields, "subject"),
    text: stringField(fields, "text"),
  };
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_CONTROL_BODY_BYTES) {
        fail(new Error("the body is too large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
    request.on("error", fail);
  });
}

function sendJson(response: ServerResponse, status: number, json: string): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(`${json}\n`);
}

function pretty(value: ControlReply): string {
  return JSON.stringify(value, null, 2);
}

export interface FakeMailServerOptions {
  imapPort: number;
  smtpPort: number;
  controlPort: number;
  user: string;
  pass: string;
}

export interface FakeMailServer {
  host: string;
  imapPort: number;
  smtpPort: number;
  controlPort: number;
  user: string;
  pass: string;
  close(): Promise<void>;
}

function listen(server: Server, port: number): Promise<number> {
  return new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(port, HOST, () => {
      server.off("error", fail);
      const address = server.address();
      done(typeof address === "object" && address ? address.port : port);
    });
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((done) => server.close(() => done()));
}

export async function startFakeMailServer(options: FakeMailServerOptions): Promise<FakeMailServer> {
  const credentials: Credentials = { user: options.user, pass: options.pass };
  const store = new Mailstore();
  await seed(store, options.user);
  const certificate = selfSignedCertificate();
  const sockets = new Set<Socket>();
  const track = (socket: Socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  };
  const sessions = new Set<ImapConnection>();
  const deliveries: SmtpDelivery[] = [];
  let delivered = 0;
  const imap = createTlsServer(certificate, (socket) => {
    track(socket);
    const session = new ImapConnection(socket, store, credentials);
    sessions.add(session);
    socket.on("close", () => sessions.delete(session));
  });
  imap.on("tlsClientError", () => undefined);
  const smtp = createTlsServer(certificate, (socket) => {
    track(socket);
    handleSmtp(socket, store, credentials, deliveries);
  });
  smtp.on("tlsClientError", () => undefined);
  const deliverOne = async (request: DeliverRequest) => {
    delivered += 1;
    const sender = request.from ?? `"${PEOPLE.marco.name}" <${PEOPLE.marco.address}>`;
    const senderAddress = addressparser(sender, { flatten: true })[0]?.address || PEOPLE.marco.address;
    const date = new Date();
    const messageId = `<deliver-${delivered}-${randomBytes(4).toString("hex")}@${domainOf(senderAddress)}>`;
    const raw = await new MailComposer({
      from: sender,
      to: { name: ACCOUNT_NAME, address: options.user },
      subject: request.subject ?? `New delivery ${delivered}`,
      text: request.text ?? `This message arrived through the control server at ${date.toISOString()}.`,
      date,
      messageId,
    })
      .compile()
      .build();
    const inbox = store.inbox();
    const message = store.append(inbox, raw, [], date);
    store.notify(inbox);
    return { folder: INBOX, uid: message.uid, messageId };
  };
  const control = createHttpServer((request, response) => {
    const path = new URL(request.url ?? "/", `http://${HOST}`).pathname;
    if (request.method === "POST" && path === "/deliver") {
      readBody(request)
        .then((body) => deliverOne(parseDeliverRequest(body)))
        .then((result) => sendJson(response, 200, pretty({ ok: true, ...result })))
        .catch((error: unknown) =>
          sendJson(response, 400, pretty({ ok: false, error: error instanceof Error ? error.message : String(error) })),
        );
      return;
    }
    if (request.method === "GET" && path === "/state") {
      sendJson(
        response,
        200,
        pretty({
          user: options.user,
          folders: [...store.folders.values()].sort(folderOrder).map((folder) => ({
            path: folder.path,
            specialUse: folder.specialUse,
            messages: folder.messages.length,
            unread: folder.unseen(),
            flagged: folder.messages.filter((message) => message.flags.has("\\Flagged")).length,
            uidValidity: folder.uidValidity,
            uidNext: folder.uidNext,
            subscribed: folder.subscribed,
          })),
          sessions: [...sessions].map((session) => session.info()),
          smtpDeliveries: deliveries,
        }),
      );
      return;
    }
    sendJson(response, 404, pretty({ ok: false, error: "use POST /deliver or GET /state" }));
  });
  control.on("connection", track);
  const imapPort = await listen(imap, options.imapPort);
  const smtpPort = await listen(smtp, options.smtpPort);
  const controlPort = await listen(control, options.controlPort);
  return {
    host: HOST,
    imapPort,
    smtpPort,
    controlPort,
    user: options.user,
    pass: options.pass,
    async close() {
      for (const socket of sockets) socket.destroy();
      await Promise.all([closeServer(imap), closeServer(smtp), closeServer(control)]);
    },
  };
}

function portOption(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error(`--${name} must be a port number`);
  return port;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      "imap-port": { type: "string" },
      "smtp-port": { type: "string" },
      "control-port": { type: "string" },
      user: { type: "string" },
      pass: { type: "string" },
    },
    strict: true,
  });
  const server = await startFakeMailServer({
    imapPort: portOption(values["imap-port"], DEFAULT_IMAP_PORT, "imap-port"),
    smtpPort: portOption(values["smtp-port"], DEFAULT_SMTP_PORT, "smtp-port"),
    controlPort: portOption(values["control-port"], DEFAULT_CONTROL_PORT, "control-port"),
    user: values.user ?? DEFAULT_USER,
    pass: values.pass ?? DEFAULT_PASS,
  });
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(
    STATE_FILE,
    `${JSON.stringify(
      {
        host: server.host,
        imap: { host: server.host, port: server.imapPort, security: "tls" },
        smtp: { host: server.host, port: server.smtpPort, security: "tls" },
        control: `http://${server.host}:${server.controlPort}`,
        user: server.user,
        pass: server.pass,
        pid: process.pid,
      },
      null,
      2,
    )}\n`,
  );
  process.stdout.write(
    `fake mail server ready: imap ${server.host}:${server.imapPort} (tls), smtp ${server.host}:${server.smtpPort} (tls), control http://${server.host}:${server.controlPort}, user ${server.user}, pass ${server.pass}\n`,
  );
  const stop = () => {
    void server.close().then(() => process.exit(0));
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

if (import.meta.main) await main();
