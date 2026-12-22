import { CHANNEL_ASSIGNMENT_LIMIT_ERROR, type ChannelTask } from "@openbot/contracts/ipc";
import { useCallback } from "react";
import { useText } from "@/shared/lib/text";

export function useStoppedTaskReason() {
  const { t, sourceText } = useText();
  return useCallback(
    (task: Pick<ChannelTask, "error">) => {
      if (task.error === CHANNEL_ASSIGNMENT_LIMIT_ERROR) return t("mobile.channel.task.assignmentLimit");
      return task.error ? sourceText(task.error) : null;
    },
    [t, sourceText],
  );
}
