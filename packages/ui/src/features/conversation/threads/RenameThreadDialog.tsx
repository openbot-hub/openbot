import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { ConfirmDialog, Input, PencilLine } from "@openbot/ui";
import { useText } from "@openbot/ui/text";
import { createSignal, untrack } from "solid-js";
import type { ThreadTabText } from "./thread-types";

export interface ThreadRename {
  title: string;
  save: (title: string) => void;
}

export function RenameThreadDialog(props: {
  rename: ThreadRename;
  text: ThreadTabText | undefined;
  opener: HTMLElement | undefined;
  onClose: () => void;
}) {
  const { t } = useText();
  const [name, setName] = createSignal(untrack(() => props.rename.title));
  const save = () => {
    const title = name().trim();
    if (!title) return;
    if (title !== props.rename.title) props.rename.save(title);
    props.onClose();
  };
  return (
    <ConfirmDialog
      open
      tone="default"
      icon={<PencilLine />}
      initialFocus="field"
      restoreFocusTarget={props.opener}
      confirmDisabled={!name().trim()}
      title={t("common.rename")}
      confirmLabel={t("common.save")}
      onCancel={props.onClose}
      onConfirm={save}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Input
          ref={(field: HTMLInputElement) => requestAnimationFrame(() => field.select())}
          dir="auto"
          aria-label={props.text?.name ?? t("conversation.threads.name")}
          maxlength={props.text?.limit ?? INPUT_LIMITS.agentTaskTitle}
          value={name()}
          onValueChange={setName}
        />
      </form>
    </ConfirmDialog>
  );
}
