import { CHANNEL_ASSIGNMENT_LIMIT_ERROR, type ChannelTask } from "@openbot/contracts/ipc";
import type { useText } from "../../text";

export function stoppedTaskReason(
  task: Pick<ChannelTask, "error"> & Partial<Pick<ChannelTask, "assignmentCount">>,
  { t, sourceText }: Pick<ReturnType<typeof useText>, "t" | "sourceText">,
): string | null {
  if (!task.error) return null;
  if (task.error === CHANNEL_ASSIGNMENT_LIMIT_ERROR)
    return task.assignmentCount ? t("channel.stoppedTask.handoffs", { count: task.assignmentCount }) : null;
  const reason = sourceText(task.error);
  return reason === t("error.backend.channelTaskStopped") ? null : reason;
}
