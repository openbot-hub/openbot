import { redactText } from "@openbot/logging";
import { type StopNote, stoppedProgramsNote } from "./developer-instructions";

export interface StoppedProgram {
  readonly command: string;
  readonly ports: readonly number[];
  readonly stoppedAt: string;
}

export interface StoppedProgramsNote extends StopNote {
  readonly programs: readonly StoppedProgram[];
  readonly named: readonly StoppedProgram[];
}

const KEPT_PROGRAMS = 50;
const NAMED_PROGRAMS = 5;
const RECENT_PROGRAMS = 5;
const COMMAND_LENGTH = 200;

function shownCommand(command: string): string {
  return redactText(command).replace(/\s+/gu, " ").trim().slice(0, COMMAND_LENGTH);
}

export class StoppedPrograms {
  readonly #programs = new Map<string, readonly StoppedProgram[]>();
  readonly #told = new Map<string, readonly StoppedProgram[]>();

  add(agentId: string, stopped: StoppedProgram): void {
    const program = { ...stopped, command: shownCommand(stopped.command) };
    const others = (this.#programs.get(agentId) ?? []).filter(({ command }) => command !== program.command);
    this.#programs.set(agentId, [...others, program].slice(-KEPT_PROGRAMS));
  }

  note(agentId: string): StoppedProgramsNote | undefined {
    const programs = this.#programs.get(agentId);
    if (!programs) return undefined;
    const servers = programs.filter(({ ports }) => ports.length > 0);
    const others = programs.filter(({ ports }) => ports.length === 0);
    const named = [...servers, ...others].slice(0, NAMED_PROGRAMS);
    return { programs, named, text: stoppedProgramsNote(named, programs.length - named.length) };
  }

  told(agentId: string, note: StoppedProgramsNote): void {
    const untold = (this.#programs.get(agentId) ?? []).filter((program) => !note.programs.includes(program));
    if (untold.length > 0) this.#programs.set(agentId, untold);
    else this.#programs.delete(agentId);
    this.#keepTold(agentId, note.named);
  }

  addTold(agentId: string, commands: readonly string[]): void {
    const stoppedAt = new Date().toISOString();
    this.#keepTold(
      agentId,
      commands.map((command) => ({ command: shownCommand(command), ports: [], stoppedAt })),
    );
  }

  toldRecently(agentId: string): readonly StoppedProgram[] {
    return this.#told.get(agentId) ?? [];
  }

  #keepTold(agentId: string, programs: readonly StoppedProgram[]): void {
    this.#told.set(agentId, [...this.toldRecently(agentId), ...programs].slice(-RECENT_PROGRAMS));
  }

  forget(agentId: string): void {
    this.#programs.delete(agentId);
    this.#told.delete(agentId);
  }

  clear(): void {
    this.#programs.clear();
    this.#told.clear();
  }
}
