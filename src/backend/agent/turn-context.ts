import { createHash } from "node:crypto";
import { AGENT_INSTRUCTION_FILE_NAMES, isAgentMemoryApp } from "@openbot/contracts/ipc";
import { isDynamicRecord, isNumber, isOneOf, isString } from "@openbot/contracts/runtime-values";
import { SHARED_COMPUTERS_CLEARED_NOTE } from "./client-computer-tools";
import {
  agentContextUpdate,
  type CodexPictureAccess,
  codexPictureAccessNote,
  type DeliveredPictureAccess,
  externalMemoryUpdate,
  type InstructionsFileText,
  instructionsFileUpdate,
  MEMORY_OFF_UPDATE,
  type MemoryContext,
  memoryContextUpdate,
  type SectionTeammates,
  SHARED_COMPUTERS_START,
  sameInstructionsFile,
  savedLoginsUpdate,
  sectionTeammatesUpdate,
} from "./developer-instructions";
import { compactionLanguageReminder, NATURAL_TURN_REMINDER } from "./openbot-personality";
import { NO_BIG_FILES_NOTE } from "./runner-files-tool";

const DELIVERED_PICTURE_ACCESS_VALUES = [
  "available",
  "free-plan",
  "api-key",
  "unknown",
  "lifted",
  "no-person",
] as const;

export interface DeliveredTurnContext {
  readonly agentContext?: string | null | undefined;
  readonly instructionsFile?: string | null | undefined;
  readonly memories?: string | null | undefined;
  readonly memoryState?: string | undefined;
  readonly sectionTeammates?: string | null | undefined;
  readonly savedLogins?: boolean | undefined;
  readonly developerInstructions?: string | null | undefined;
  readonly promptsSinceInstructions?: number | undefined;
  readonly sharedComputers?: string | null | undefined;
  readonly bigFiles?: string | null | undefined;
  readonly pictureAccess?: DeliveredPictureAccess | undefined;
}

export function turnContextDigest(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function normalizedSectionTeammates(section: SectionTeammates | null): SectionTeammates | null {
  if (!section) return null;
  return {
    name: section.name,
    members: [...section.members].sort((left, right) => compareText(left.id, right.id)),
  };
}

function memoryContextDigest(context: MemoryContext): string {
  return turnContextDigest(JSON.stringify(context.memories));
}

function sectionTeammatesDigest(section: SectionTeammates | null): string {
  return turnContextDigest(JSON.stringify(normalizedSectionTeammates(section)));
}

function instructionsFileDigest(file: InstructionsFileText | null): string {
  return turnContextDigest(JSON.stringify(file));
}

function currentMemoryState(params: unknown): string {
  if (readMemoryContext(params)) return "openbot";
  const app = isDynamicRecord(params) ? params.memoryApp : undefined;
  return isAgentMemoryApp(app) ? app : "off";
}

export function deliveredTurnContextFromParams(params: unknown, includeSessionText: boolean): DeliveredTurnContext {
  if (!isDynamicRecord(params)) return {};
  const memories = readMemoryContext(params);
  const developerInstructions = isString(params.developerInstructions) ? params.developerInstructions : "";
  const pictureAccess = isOneOf(DELIVERED_PICTURE_ACCESS_VALUES, params.pictureAccess)
    ? params.pictureAccess
    : undefined;
  return {
    ...(includeSessionText && isString(params.agentContext)
      ? { agentContext: turnContextDigest(params.agentContext) }
      : {}),
    ...(includeSessionText && "instructionsFile" in params
      ? { instructionsFile: instructionsFileDigest(readInstructionsFile(params.instructionsFile)) }
      : {}),
    memories: memories ? memoryContextDigest(memories) : null,
    memoryState: currentMemoryState(params),
    ...("sectionTeammates" in params
      ? { sectionTeammates: sectionTeammatesDigest(readSectionTeammates(params.sectionTeammates)) }
      : {}),
    ...(typeof params.savedLogins === "boolean" ? { savedLogins: params.savedLogins } : {}),
    ...(developerInstructions.length > 0 ? { developerInstructions: turnContextDigest(developerInstructions) } : {}),
    ...(isString(params.openBotSharedComputers)
      ? {
          sharedComputers: params.openBotSharedComputers ? turnContextDigest(params.openBotSharedComputers) : null,
        }
      : {}),
    ...(isString(params.openBotBigFiles)
      ? { bigFiles: params.openBotBigFiles ? turnContextDigest(params.openBotBigFiles) : null }
      : {}),
    ...(pictureAccess !== undefined ? { pictureAccess } : {}),
  };
}

export function parseDeliveredTurnContext(value: unknown): DeliveredTurnContext | null {
  if (!isDynamicRecord(value)) return null;
  const readNullableString = (field: unknown): string | null | undefined =>
    field === null ? null : isString(field) ? field : undefined;
  const agentContext = readNullableString(value.agentContext);
  const instructionsFile = readNullableString(value.instructionsFile);
  const memories = readNullableString(value.memories);
  const memoryState = isString(value.memoryState) ? value.memoryState : undefined;
  const sectionTeammates = readNullableString(value.sectionTeammates);
  const savedLogins = typeof value.savedLogins === "boolean" ? value.savedLogins : undefined;
  const developerInstructions = readNullableString(value.developerInstructions);
  const promptsSinceInstructions =
    isNumber(value.promptsSinceInstructions) &&
    Number.isInteger(value.promptsSinceInstructions) &&
    value.promptsSinceInstructions > 0
      ? value.promptsSinceInstructions
      : undefined;
  const sharedComputers = readNullableString(value.sharedComputers);
  const bigFiles = readNullableString(value.bigFiles);
  const pictureAccess = isOneOf(DELIVERED_PICTURE_ACCESS_VALUES, value.pictureAccess) ? value.pictureAccess : undefined;
  if (
    agentContext === undefined &&
    instructionsFile === undefined &&
    memories === undefined &&
    memoryState === undefined &&
    sectionTeammates === undefined &&
    savedLogins === undefined &&
    developerInstructions === undefined &&
    promptsSinceInstructions === undefined &&
    sharedComputers === undefined &&
    bigFiles === undefined &&
    pictureAccess === undefined
  )
    return null;
  return {
    ...(agentContext !== undefined ? { agentContext } : {}),
    ...(instructionsFile !== undefined ? { instructionsFile } : {}),
    ...(memories !== undefined ? { memories } : {}),
    ...(memoryState !== undefined ? { memoryState } : {}),
    ...(sectionTeammates !== undefined ? { sectionTeammates } : {}),
    ...(savedLogins !== undefined ? { savedLogins } : {}),
    ...(developerInstructions !== undefined ? { developerInstructions } : {}),
    ...(promptsSinceInstructions !== undefined ? { promptsSinceInstructions } : {}),
    ...(sharedComputers !== undefined ? { sharedComputers } : {}),
    ...(bigFiles !== undefined ? { bigFiles } : {}),
    ...(pictureAccess !== undefined ? { pictureAccess } : {}),
  };
}

export function readDeliveredTurnContext(params: unknown): DeliveredTurnContext | null {
  return isDynamicRecord(params) ? parseDeliveredTurnContext(params.deliveredTurnContext) : null;
}

interface SessionText<T> {
  readonly current: T;
  delivered: T | undefined;
  readonly atStart?: { readonly value: T };
}

function nextSessionText<T>(
  known: SessionText<T> | undefined,
  current: T,
  inSession: boolean,
  unknownDelivery: T | undefined,
  same: (a: T, b: T) => boolean,
): SessionText<T> {
  if (!known)
    return inSession
      ? { current, delivered: current, atStart: { value: current } }
      : { current, delivered: unknownDelivery };
  const { atStart, delivered } = known;
  return { current, delivered, ...(atStart && same(atStart.value, current) ? { atStart } : {}) };
}

export class TurnContext {
  readonly #memories = new Map<string, { current: MemoryContext; delivered: MemoryContext | null }>();
  readonly #teammates = new Map<
    string,
    { current: SectionTeammates | null; delivered: SectionTeammates | null | undefined }
  >();
  readonly #instructionsFiles = new Map<string, SessionText<InstructionsFileText | null>>();
  readonly #instructionsReadByCli = new Set<string>();
  readonly #otherRules = new Map<string, readonly string[]>();
  readonly #savedLogins = new Map<string, { current: boolean; delivered: boolean | undefined }>();
  readonly #agentContexts = new Map<string, SessionText<string>>();
  readonly #styleReminders = new Set<string>();
  readonly #sharedComputers = new Map<string, string>();
  readonly #bigFiles = new Map<string, string>();
  readonly #apiReferences = new Map<string, string>();
  readonly #pictureAccess = new Map<string, DeliveredPictureAccess>();
  readonly #memoryMoved = new Map<string, string>();
  readonly #stopNotes = new Map<string, string>();
  readonly #compacted = new Set<string>();
  readonly #reminded = new Set<string>();
  readonly #restored = new Map<string, InstructionsFileText | null>();
  readonly #userLanguageSamples = new Map<string, string>();

  set(threadId: string, params: unknown, resume: boolean): void {
    const persisted = resume ? readDeliveredTurnContext(params) : null;
    if (resume && !this.#pictureAccess.has(threadId))
      this.#pictureAccess.set(threadId, persisted?.pictureAccess ?? "unknown");
    if (resume && !this.#sharedComputers.has(threadId) && persisted?.sharedComputers)
      this.#sharedComputers.set(threadId, persisted.sharedComputers);
    if (resume && !this.#bigFiles.has(threadId) && persisted?.bigFiles !== undefined)
      this.#bigFiles.set(threadId, persisted.bigFiles ?? "");
    if (isDynamicRecord(params) && params.turnStyleReminder === true) this.#styleReminders.add(threadId);
    else this.#styleReminders.delete(threadId);
    const current = readMemoryContext(params);
    if (current) {
      const memory = this.#memories.get(threadId);
      if (memory) memory.current = current;
      else
        this.#memories.set(threadId, {
          current,
          delivered: persisted?.memories && persisted.memories === memoryContextDigest(current) ? current : null,
        });
      this.#memoryMoved.delete(threadId);
    } else {
      if (
        this.#memories.get(threadId)?.delivered ||
        (resume && carriesTurnContext(params) && persisted?.memoryState !== currentMemoryState(params))
      )
        this.#memoryMoved.set(threadId, memoryMovedUpdate(params));
      this.#memories.delete(threadId);
    }
    if (isDynamicRecord(params) && typeof params.savedLogins === "boolean") {
      const logins = this.#savedLogins.get(threadId);
      if (logins) logins.current = params.savedLogins;
      else
        this.#savedLogins.set(threadId, {
          current: params.savedLogins,
          delivered: persisted?.savedLogins !== undefined ? persisted.savedLogins : resume ? undefined : false,
        });
    }
    if (isDynamicRecord(params) && isString(params.agentContext))
      this.#agentContexts.set(
        threadId,
        nextSessionText(
          this.#agentContexts.get(threadId),
          params.agentContext,
          params.agentContextInSession === true,
          persisted?.agentContext && persisted.agentContext === turnContextDigest(params.agentContext)
            ? params.agentContext
            : undefined,
          (a, b) => a === b,
        ),
      );
    if (isDynamicRecord(params) && Array.isArray(params.otherRules))
      this.#otherRules.set(threadId, params.otherRules.filter(isString));
    if (isDynamicRecord(params) && "instructionsFile" in params) {
      const currentFile = readInstructionsFile(params.instructionsFile);
      const known = this.#instructionsFiles.get(threadId);
      const recorded = persisted?.instructionsFile;
      const sameAsRecorded = recorded === instructionsFileDigest(currentFile);
      const readByCli = params.instructionsFileReadByCli === true;
      if (readByCli) this.#instructionsReadByCli.add(threadId);
      else this.#instructionsReadByCli.delete(threadId);
      const noTextToReplace = readByCli && (known ? known.delivered === null : !recorded || sameAsRecorded);
      this.#instructionsFiles.set(
        threadId,
        nextSessionText(
          noTextToReplace ? undefined : known,
          currentFile,
          noTextToReplace || params.instructionsFileInSession === true,
          sameAsRecorded ? currentFile : resume ? undefined : null,
          sameInstructionsFile,
        ),
      );
    }
    if (!isDynamicRecord(params) || !("sectionTeammates" in params)) return;
    const section = readSectionTeammates(params.sectionTeammates);
    const teammates = this.#teammates.get(threadId);
    if (teammates) teammates.current = section;
    else
      this.#teammates.set(threadId, {
        current: section,
        delivered:
          persisted?.sectionTeammates && persisted.sectionTeammates === sectionTeammatesDigest(section)
            ? section
            : resume
              ? undefined
              : null,
      });
  }

  rememberUserLanguage(threadId: string, params: unknown): void {
    if (isDynamicRecord(params) && isString(params.userLanguageSample) && params.userLanguageSample.length > 0)
      this.#userLanguageSamples.set(threadId, params.userLanguageSample);
  }

  noteSteer(threadId: string, input: readonly unknown[]): void {
    const sharedComputersEnd = "</openbot_shared_computers>";
    let matched: string | null = null;
    for (const item of input) {
      if (!isDynamicRecord(item) || item.type !== "text" || !isString(item.text)) continue;
      const start = item.text.lastIndexOf(SHARED_COMPUTERS_START);
      if (start === -1) continue;
      const end = item.text.indexOf(sharedComputersEnd, start);
      matched = end === -1 ? SHARED_COMPUTERS_START : item.text.slice(start, end + sharedComputersEnd.length);
    }
    if (matched === SHARED_COMPUTERS_CLEARED_NOTE) this.#sharedComputers.delete(threadId);
    else if (matched !== null) this.#sharedComputers.set(threadId, turnContextDigest(matched));
  }

  take(threadId: string, params: unknown, command = false, pictureAccess?: CodexPictureAccess): string[] {
    if (isDynamicRecord(params) && isString(params.openBotStopNote))
      this.#stopNotes.set(threadId, params.openBotStopNote);
    if (!command) this.rememberUserLanguage(threadId, params);
    const stopNote = command ? undefined : this.#stopNotes.get(threadId);
    if (stopNote !== undefined) this.#stopNotes.delete(threadId);
    this.#restored.delete(threadId);
    const memory = this.#memories.get(threadId);
    const teammates = this.#teammates.get(threadId);
    const file = this.#instructionsFiles.get(threadId);
    const logins = this.#savedLogins.get(threadId);
    const context = this.#agentContexts.get(threadId);
    const sharedComputers =
      !command && isDynamicRecord(params) && isString(params.openBotSharedComputers)
        ? params.openBotSharedComputers
        : undefined;
    const sharedComputersDigest =
      sharedComputers === undefined ? undefined : sharedComputers.length > 0 ? turnContextDigest(sharedComputers) : "";
    const previousSharedComputers = this.#sharedComputers.get(threadId);
    const sharedComputersBlock =
      sharedComputers === undefined || sharedComputersDigest === previousSharedComputers
        ? null
        : sharedComputers.length > 0
          ? sharedComputers
          : previousSharedComputers !== undefined
            ? SHARED_COMPUTERS_CLEARED_NOTE
            : null;
    const bigFiles =
      !command && isDynamicRecord(params) && isString(params.openBotBigFiles) ? params.openBotBigFiles : undefined;
    const bigFilesDigest = bigFiles === undefined ? undefined : bigFiles.length > 0 ? turnContextDigest(bigFiles) : "";
    const previousBigFiles = this.#bigFiles.get(threadId) ?? "";
    const bigFilesBlock =
      bigFiles === undefined || bigFilesDigest === previousBigFiles ? null : bigFiles || NO_BIG_FILES_NOTE;
    if (bigFilesDigest !== undefined) this.#bigFiles.set(threadId, bigFilesDigest);
    if (command || sharedComputers === "") this.#sharedComputers.delete(threadId);
    else if (sharedComputersDigest !== undefined) this.#sharedComputers.set(threadId, sharedComputersDigest);
    const apiReference =
      !command && isDynamicRecord(params) && isString(params.openBotApiReference)
        ? params.openBotApiReference
        : undefined;
    const apiReferenceDigest = apiReference !== undefined ? turnContextDigest(apiReference) : undefined;
    const apiReferenceBlock =
      apiReference !== undefined && apiReferenceDigest !== this.#apiReferences.get(threadId) ? apiReference : null;
    if (command) this.#apiReferences.delete(threadId);
    else if (apiReferenceDigest !== undefined) this.#apiReferences.set(threadId, apiReferenceDigest);
    const deliveredAccess = this.#pictureAccess.get(threadId);
    const noPersonWaits = isDynamicRecord(params) && params.openBotNoPersonWaits === true;
    const pictureNote =
      !command && teammates && pictureAccess
        ? codexPictureAccessNote(deliveredAccess, pictureAccess, noPersonWaits)
        : null;
    if (!command && pictureAccess) {
      if (pictureAccess === "available") {
        const hadNote = deliveredAccess !== undefined && deliveredAccess !== "available";
        this.#pictureAccess.set(threadId, hadNote ? "lifted" : "available");
      } else if (!noPersonWaits) {
        this.#pictureAccess.set(threadId, pictureAccess);
      } else if (pictureNote !== null) {
        this.#pictureAccess.set(threadId, "no-person");
      }
    }
    const blocks = command
      ? []
      : [
          stopNote ?? null,
          context ? agentContextUpdate(context.delivered, context.current) : null,
          memory ? memoryContextUpdate(memory.delivered, memory.current) : null,
          this.#memoryMoved.get(threadId) ?? null,
          teammates ? sectionTeammatesUpdate(teammates.delivered, teammates.current) : null,
          file
            ? instructionsFileUpdate(file.delivered, file.current, this.#instructionsReadByCli.has(threadId), [
                ...(this.#otherRules.get(threadId) ?? []),
                ...(memory?.current.memories.map(({ text }) => text) ?? []),
              ])
            : null,
          logins ? savedLoginsUpdate(logins.delivered, logins.current) : null,
          pictureNote,
          sharedComputersBlock,
          bigFilesBlock,
          this.#styleReminders.has(threadId) ? NATURAL_TURN_REMINDER : null,
          this.#compacted.has(threadId) ? compactionLanguageReminder(this.#userLanguageSamples.get(threadId)) : null,
          apiReferenceBlock,
          isDynamicRecord(params) && isString(params.openBotLocalTime) ? params.openBotLocalTime : null,
        ].filter((block): block is string => block !== null);
    if (memory) memory.delivered = command ? null : memory.current;
    if (!command) {
      this.#memoryMoved.delete(threadId);
      if (this.#compacted.delete(threadId)) this.#reminded.add(threadId);
      else this.#reminded.delete(threadId);
    }
    if (teammates) teammates.delivered = command ? undefined : teammates.current;
    if (file) file.delivered = command ? file.atStart?.value : file.current;
    if (logins) logins.delivered = command ? undefined : logins.current;
    if (context) context.delivered = command ? context.atStart?.value : context.current;
    return blocks;
  }

  resend(threadId: string): void {
    const memory = this.#memories.get(threadId);
    if (memory) memory.delivered = null;
    const teammates = this.#teammates.get(threadId);
    if (teammates) teammates.delivered = undefined;
    const file = this.#instructionsFiles.get(threadId);
    if (file) file.delivered = file.atStart?.value;
    const logins = this.#savedLogins.get(threadId);
    if (logins) logins.delivered = undefined;
    const context = this.#agentContexts.get(threadId);
    if (context) context.delivered = context.atStart?.value;
    this.#sharedComputers.delete(threadId);
    this.#bigFiles.delete(threadId);
    this.#apiReferences.delete(threadId);
    const pictureAccess = this.#pictureAccess.get(threadId);
    if (pictureAccess && pictureAccess !== "available") this.#pictureAccess.set(threadId, "unknown");
    if (this.#reminded.delete(threadId)) this.#compacted.add(threadId);
  }

  forgetUserLanguage(threadId: string): void {
    this.#userLanguageSamples.delete(threadId);
  }

  noteCompaction(threadId: string): void {
    const restored = this.#restored.get(threadId);
    this.#restored.delete(threadId);
    this.resend(threadId);
    if (restored === undefined) {
      this.#compacted.add(threadId);
      return;
    }
    this.#compacted.delete(threadId);
    this.#reminded.add(threadId);
    const file = this.#instructionsFiles.get(threadId);
    if (file) file.delivered = restored;
  }

  lastInstructionsFile(threadId: string): InstructionsFileText | null | undefined {
    const file = this.#instructionsFiles.get(threadId);
    return file?.delivered === undefined ? file?.current : file.delivered;
  }

  restoreAfterCompaction(threadId: string, latest: InstructionsFileText | null | undefined): string {
    const file = this.#instructionsFiles.get(threadId);
    const sent = readInstructionsFile(latest);
    const known = latest === undefined ? null : (sent ?? this.lastInstructionsFile(threadId));
    if (file) file.delivered = sent;
    if (this.#compacted.delete(threadId)) this.#reminded.add(threadId);
    else this.#restored.set(threadId, sent);
    return [
      known ? instructionsFileUpdate(undefined, sent) : null,
      compactionLanguageReminder(this.#userLanguageSamples.get(threadId)),
    ]
      .filter((block): block is string => block !== null)
      .join("\n\n");
  }

  forget(threadId: string): void {
    this.#memories.delete(threadId);
    this.#teammates.delete(threadId);
    this.#instructionsFiles.delete(threadId);
    this.#instructionsReadByCli.delete(threadId);
    this.#otherRules.delete(threadId);
    this.#savedLogins.delete(threadId);
    this.#agentContexts.delete(threadId);
    this.#styleReminders.delete(threadId);
    this.#sharedComputers.delete(threadId);
    this.#bigFiles.delete(threadId);
    this.#apiReferences.delete(threadId);
    this.#pictureAccess.delete(threadId);
    this.#memoryMoved.delete(threadId);
    this.#stopNotes.delete(threadId);
    this.#compacted.delete(threadId);
    this.#reminded.delete(threadId);
    this.#restored.delete(threadId);
    this.#userLanguageSamples.delete(threadId);
  }
}

function carriesTurnContext(params: unknown): boolean {
  return isDynamicRecord(params) && "sectionTeammates" in params;
}

function memoryMovedUpdate(params: unknown): string {
  const app = isDynamicRecord(params) ? params.memoryApp : undefined;
  return isAgentMemoryApp(app) ? externalMemoryUpdate(app) : MEMORY_OFF_UPDATE;
}

function readMemoryContext(params: unknown): MemoryContext | null {
  const context = isDynamicRecord(params) ? params.memoryContext : undefined;
  if (!isDynamicRecord(context) || !Array.isArray(context.memories)) return null;
  if (!isNumber(context.storedCount) || !isNumber(context.limit)) return null;
  const memories = context.memories.filter(
    (memory): memory is MemoryContext["memories"][number] =>
      isDynamicRecord(memory) &&
      isString(memory.id) &&
      isString(memory.text) &&
      isOneOf(["automatic", "manual"] as const, memory.origin),
  );
  return { memories, storedCount: context.storedCount, limit: context.limit };
}

function readSectionTeammates(value: unknown): SectionTeammates | null {
  if (!isDynamicRecord(value) || !isString(value.name) || !Array.isArray(value.members)) return null;
  const members = value.members.filter(
    (member): member is SectionTeammates["members"][number] =>
      isDynamicRecord(member) && isString(member.id) && isString(member.name) && isString(member.title),
  );
  return members.length > 0 ? normalizedSectionTeammates({ name: value.name, members }) : null;
}

function readInstructionsFile(value: unknown): InstructionsFileText | null {
  if (!isDynamicRecord(value) || !isOneOf(AGENT_INSTRUCTION_FILE_NAMES, value.fileName)) return null;
  if (!isString(value.text) || value.text.length === 0 || typeof value.truncated !== "boolean") return null;
  return {
    fileName: value.fileName,
    text: value.text,
    truncated: value.truncated,
    ...(isString(value.digest) ? { digest: value.digest } : {}),
  };
}
