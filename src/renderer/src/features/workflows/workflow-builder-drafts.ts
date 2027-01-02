import type { DraftAttachment } from "@openbot/contracts/ipc";
import { createSignal } from "solid-js";

interface BuilderDraft {
  text: string;
  attachments: DraftAttachment[];
  sending: boolean;
}

type Drafts = Readonly<Record<string, Readonly<Record<string, BuilderDraft>>>>;

const EMPTY_BUILDER_DRAFT: BuilderDraft = { text: "", attachments: [], sending: false };

const [drafts, setDrafts] = createSignal<Drafts>({});

export const hasContent = (draft: BuilderDraft) => draft.text.trim() !== "" || draft.attachments.length > 0;

export function builderDraft(serverId: string, workflowId: string): BuilderDraft {
  return drafts()[serverId]?.[workflowId] ?? EMPTY_BUILDER_DRAFT;
}

export function changeBuilderDraft(
  serverId: string,
  workflowId: string,
  change: (draft: BuilderDraft) => BuilderDraft,
): void {
  setDrafts((current) => {
    const { [workflowId]: before = EMPTY_BUILDER_DRAFT, ...others } = current[serverId] ?? {};
    const next = change(before);
    const kept = next.sending || next.text !== "" || next.attachments.length > 0;
    return { ...current, [serverId]: kept ? { ...others, [workflowId]: next } : others };
  });
}

export function keepBuilderDraftsOf(serverId: string, keep: (workflowId: string) => boolean): void {
  setDrafts((current) => {
    const stored = Object.entries(current[serverId] ?? {});
    const kept = stored.filter(([workflowId]) => keep(workflowId));
    return kept.length === stored.length ? current : { ...current, [serverId]: Object.fromEntries(kept) };
  });
}

export function keepBuilderDrafts(keep: (serverId: string) => boolean): void {
  setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([serverId]) => keep(serverId))));
}

export function hasBuilderDraft(): boolean {
  return Object.values(drafts()).some((workflows) => Object.values(workflows).some(hasContent));
}
