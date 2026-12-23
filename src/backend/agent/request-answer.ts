import type { DeliveryContext } from "../mailbox-store";

export function continuesRequest(deliveries: readonly DeliveryContext[], turnId: string): boolean {
  return (
    deliveries.length > 0 &&
    deliveries.every(({ planContinuation }) => planContinuation?.turnIds.some((id) => id !== turnId) === true)
  );
}
