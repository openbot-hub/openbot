import type { StudioStarterApp } from "@openbot/contracts/game-studio";
import type { CreateAgentInput } from "@openbot/contracts/ipc";
import type { CreationModelChoice } from "@openbot/ui/features/agents/agent-creation-model";
import type { StudioChatSize } from "@openbot/ui/features/game-studio/StudioProjectView";
import { createEffect, createStore } from "solid-js";
import { createStudioFiles } from "./studio-files";
import { readStudioTabs, type StudioTabs, studioTabsKey, writeStudioTabs } from "./studio-tabs-storage";

export interface StudioModelChoice extends CreationModelChoice {
  fastMode?: boolean | undefined;
  ultrafast?: boolean | undefined;
}

export function sameFiles(first: readonly string[] = [], second: readonly string[] = []) {
  return first.length === second.length && first.every((id, index) => id === second[index]);
}

export function createGameStudioDraft(serverId: string | undefined, accountId: string | undefined) {
  const key = studioTabsKey(serverId, accountId);
  const files = createStudioFiles(serverId);
  const [state, setState] = createStore<
    StudioTabs & {
      drafts: Record<string, string>;
      hiddenPreviews: Record<string, boolean>;
      chatSizes: Record<string, StudioChatSize>;
      typed: string;
      starters: Record<string, StudioStarterApp>;
      play: { id: string; inPage: boolean } | null;
      model: StudioModelChoice | undefined;
      sending: boolean;
    }
  >({
    ...readStudioTabs(key),
    drafts: {},
    hiddenPreviews: {},
    chatSizes: {},
    typed: "",
    starters: {},
    play: null,
    model: undefined,
    sending: false,
  });
  if (key) {
    createEffect(
      () => ({ tabs: [...state.tabs], projectId: state.projectId }),
      ({ tabs, projectId }) => {
        writeStudioTabs(key, tabs, projectId);
      },
      { defer: true },
    );
  }
  const hasIdea = () => !!state.typed || state.sending || files.held(null);
  function selectProject(id: string | null) {
    const keepsIdea = hasIdea();
    setState((draft) => {
      if (!draft.tabs.length && id && keepsIdea) draft.tabs.push(null);
      if (!draft.tabs.includes(id)) draft.tabs.push(id);
      draft.projectId = id;
      draft.play = null;
    });
  }
  function playProject(id: string) {
    openGame(id);
    setState((draft) => {
      delete draft.hiddenPreviews[id];
      draft.play = { id, inPage: false };
    });
  }
  function finishPlayRequest() {
    setState((draft) => {
      draft.play = null;
    });
  }
  function openGame(id: string) {
    selectProject(id);
    if (!hasIdea()) closeTabs([null]);
  }
  function closeTabs(ids: readonly (string | null)[]) {
    setState((draft) => {
      const closing = new Set(ids);
      const active = draft.tabs.indexOf(draft.projectId);
      const remaining = draft.tabs.filter((id) => !closing.has(id));
      if (closing.has(draft.projectId)) {
        const before = draft.tabs.slice(0, active).filter((id) => !closing.has(id)).length;
        draft.projectId = remaining[Math.min(before, remaining.length - 1)] ?? null;
      }
      draft.tabs = remaining.some((id) => id !== null) ? remaining : [];
    });
  }
  function moveTab(id: string | null, target: string | null) {
    setState((draft) => {
      const from = draft.tabs.indexOf(id);
      const to = draft.tabs.indexOf(target);
      if (from < 0 || to < 0 || from === to) return;
      draft.tabs.splice(from, 1);
      draft.tabs.splice(to, 0, id);
    });
  }
  function forgetProject(id: string) {
    closeTabs([id]);
    setState((draft) => {
      delete draft.drafts[id];
      delete draft.hiddenPreviews[id];
      delete draft.chatSizes[id];
      delete draft.starters[id];
    });
  }
  const previewOpen = (id = state.projectId) => !id || !state.hiddenPreviews[id];
  function togglePreview() {
    setState((draft) => {
      const id = draft.projectId;
      if (!id) return;
      if (draft.hiddenPreviews[id]) delete draft.hiddenPreviews[id];
      else draft.hiddenPreviews[id] = true;
    });
  }
  function resizeChat(id: string, dimension: keyof StudioChatSize, pixels: number | undefined) {
    setState((draft) => {
      if (draft.chatSizes[id]?.[dimension] === pixels) return;
      const next = { ...draft.chatSizes[id] };
      if (pixels === undefined) delete next[dimension];
      else next[dimension] = pixels;
      draft.chatSizes[id] = next;
    });
  }
  function changeProjectDraft(id: string, value: string) {
    setState((draft) => {
      if (value) draft.drafts[id] = value;
      else delete draft.drafts[id];
    });
  }
  let request: CreateAgentInput | undefined;
  function selectModel(model: StudioModelChoice) {
    setState((draft) => {
      draft.model = model;
    });
  }
  function change(text: string) {
    setState((draft) => {
      draft.typed = text;
    });
  }
  function begin(input: CreateAgentInput) {
    setState((draft) => {
      draft.sending = true;
    });
    if (
      request?.initialMessage === input.initialMessage &&
      request.provider === input.provider &&
      request.model === input.model &&
      request.reasoningEffort === input.reasoningEffort &&
      request.fastMode === input.fastMode &&
      request.ultrafast === input.ultrafast &&
      request.starter?.app === input.starter?.app &&
      request.starter?.language === input.starter?.language &&
      sameFiles(request.attachmentDraftIds, input.attachmentDraftIds)
    )
      return request;
    request = input;
    return request;
  }
  function finish(createdId: string | undefined) {
    const starter = request?.starter?.app;
    if (createdId) {
      files.clear(null, request?.attachmentDraftIds ?? []);
      request = undefined;
    }
    setState((draft) => {
      if (createdId) {
        const index = draft.tabs.indexOf(null);
        if (index >= 0) draft.tabs.splice(index, 1);
        if (!draft.tabs.includes(createdId)) draft.tabs.splice(index < 0 ? draft.tabs.length : index, 0, createdId);
        if (draft.projectId === null) draft.projectId = createdId;
        if (starter) {
          draft.starters[createdId] = starter;
          if (draft.projectId === createdId) draft.play = { id: createdId, inPage: true };
        } else draft.typed = "";
      }
      draft.sending = false;
    });
  }
  return {
    serverId,
    state,
    files,
    change,
    selectModel,
    begin,
    finish,
    selectProject,
    openGame,
    playProject,
    finishPlayRequest,
    closeTabs,
    forgetProject,
    moveTab,
    previewOpen,
    togglePreview,
    resizeChat,
    changeProjectDraft,
  };
}

export type GameStudioDraft = ReturnType<typeof createGameStudioDraft>;
