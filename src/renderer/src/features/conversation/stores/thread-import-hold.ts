import type { AttachmentImportEvent } from "@openbot/contracts/ipc";
import type { ThreadImport } from "./thread-composer-actions";

type SettledImportEvent = Extract<AttachmentImportEvent, { type: "completed" | "error" }>;

export function createThreadImportHold(imports: ReadonlyMap<string, ThreadImport>) {
  const held = new Map<string, SettledImportEvent>();
  let unsubscribe = () => {};

  function stop(): void {
    unsubscribe();
    unsubscribe = () => {};
  }

  return {
    start(subscribe: (listener: (event: AttachmentImportEvent) => void) => () => void): void {
      stop();
      if (imports.size === 0) return;
      unsubscribe = subscribe((event) => {
        if (event.type !== "completed" && event.type !== "error") return;
        if (imports.has(event.requestId)) held.set(event.requestId, event);
      });
    },
    take(): SettledImportEvent[] {
      stop();
      const events = [...held.values()].filter((event) => imports.has(event.requestId));
      held.clear();
      return events;
    },
  };
}
