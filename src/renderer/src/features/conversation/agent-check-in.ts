import { AGENT_CHECK_IN_INSTRUCTION, AGENT_CHECK_IN_SCHEDULE } from "@openbot/team-client/follow-ups";
import { localTimeZone, routineActiveSaveInput } from "./routine-summary";
import type { RoutineEditorRecord, RoutinesPort } from "./routines-port";

function hasCheckInInstruction(routine: Pick<RoutineEditorRecord, "instruction">): boolean {
  return routine.instruction.trim() === AGENT_CHECK_IN_INSTRUCTION;
}

export async function agentCheckInOn(port: RoutinesPort, routines: readonly RoutineEditorRecord[]): Promise<boolean> {
  if (port.checkIn) return port.checkIn.read();
  return routines.some((routine) => routine.active && hasCheckInInstruction(routine));
}

export async function setAgentCheckIn(port: RoutinesPort, on: boolean, name: string): Promise<void> {
  if (port.checkIn) await port.checkIn.set({ on, name, timezone: localTimeZone() });
  else await setCheckInByInstruction(port, on, name);
}

async function setCheckInByInstruction(port: RoutinesPort, on: boolean, name: string): Promise<void> {
  const checkIns = (await port.list()).filter(hasCheckInInstruction);
  if (!on) {
    for (const routine of checkIns) await port.remove(routine.id);
    return;
  }
  if (checkIns.some((routine) => routine.active)) return;
  const [paused] = checkIns;
  if (paused) {
    await port.save(routineActiveSaveInput(paused, true));
    return;
  }
  await port.save({
    routineId: null,
    name,
    instruction: AGENT_CHECK_IN_INSTRUCTION,
    active: true,
    timezone: localTimeZone(),
    schedule: AGENT_CHECK_IN_SCHEDULE,
  });
}
