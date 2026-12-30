import { createEffect, createSignal } from "solid-js";
import { conversationPort } from "./conversation-port";

export function createRoutineMonitoring(agentId: () => string | undefined) {
  const [monitored, setMonitored] = createSignal<boolean | undefined>(undefined);
  let generation = 0;
  const read = (current: string) => {
    const request = ++generation;
    conversationPort()
      .getRoutineMonitoring(current)
      .then(
        (next) => {
          if (request === generation) setMonitored(next);
        },
        () => undefined,
      );
  };
  createEffect(agentId, (current) => {
    generation += 1;
    setMonitored(undefined);
    if (current) read(current);
  });
  return {
    monitored,
    async set(next: boolean) {
      const current = agentId();
      if (!current) return;
      const request = ++generation;
      setMonitored(next);
      try {
        const saved = await conversationPort().setRoutineMonitoring({ agentId: current, monitored: next });
        if (request === generation) setMonitored(saved);
      } catch (error) {
        if (request === generation) {
          setMonitored(!next);
          read(current);
        }
        throw error;
      }
    },
  };
}
