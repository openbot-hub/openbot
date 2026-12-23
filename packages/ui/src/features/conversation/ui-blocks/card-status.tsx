import type { UiBlockStatus } from "@openbot/contracts/ui-blocks";
import { Check, Clock3, X } from "@openbot/ui";

export type ClosedUiBlockStatus = Exclude<UiBlockStatus, "pending">;

const statusIcons = { answered: Check, expired: Clock3, closed: X } as const;

export function StatusMark(props: { status: ClosedUiBlockStatus }) {
  const Icon = statusIcons[props.status];
  return <Icon class="ui-block-status-mark" data-status={props.status} aria-hidden="true" />;
}
