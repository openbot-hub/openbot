import { Button, buttonVariants, ContextMenu, Gamepad, Pencil, PencilLine, Tabs, Trash2, X } from "@openbot/ui";
import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { createPointerDrag } from "../../components/createPointerDrag";
import { createTabRow } from "../../components/createTabRow";
import { useText } from "../../text";
import { TabCloseMenu } from "../conversation/threads/TabCloseMenu";

type TabId = string | null;

export interface StudioTabsProps {
  projects: readonly { id: string; name: string }[];
  tabs: readonly TabId[];
  selected: TabId;
  sending: boolean;
  onSelect: (id: TabId) => void;
  onCloseTabs: (ids: readonly TabId[]) => void;
  onMoveTab: (id: TabId, target: TabId) => void;
  onRenameTab?: ((id: string) => void) | undefined;
  onDeleteTab?: ((id: string) => void) | undefined;
}

export const studioTabKey = (id: TabId) => (id === null ? "new" : `project-${id}`);

export const studioPanelId = (id: TabId) => `studio-panel-${studioTabKey(id)}`;

export function StudioProjectTabs(props: StudioTabsProps) {
  const { t } = useText();
  let list: HTMLDivElement | undefined;
  let dragging: { id: TabId; x: number; top: number; delta: number; frame: number } | undefined;
  const [drop, setDrop] = createSignal<{ id: TabId; side: "start" | "end" }>();
  const names = createMemo(() => new Map(props.projects.map((project) => [project.id, project.name])));
  const selectedTab = () => list?.querySelector<HTMLElement>('.side-panel-tab-select[aria-selected="true"]');
  const reveal = () => selectedTab()?.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" });
  let listWidth = 0;
  const tabRow = createTabRow({
    list: () => list,
    tabs: (element) => [...element.querySelectorAll<HTMLElement>(".studio-tab")],
    key: (tab) => tab.dataset.tabId ?? "",
    measured() {
      if (!list || list.clientWidth === listWidth) return;
      listWidth = list.clientWidth;
      reveal();
    },
  });
  const fadeStart = () => (tabRow.row.fadeStart ? "" : undefined);
  const fadeEnd = () => (tabRow.row.fadeEnd ? "" : undefined);
  onSettled(() => {
    if (!list) return;
    const unbind = tabRow.bind(list);
    const direction = new MutationObserver(() => {
      reveal();
      tabRow.measure();
    });
    direction.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => {
      direction.disconnect();
      cancelDrag();
      unbind();
    };
  });
  createEffect(
    () => [props.selected, ...props.tabs],
    () => {
      tabRow.measure();
      const frame = requestAnimationFrame(reveal);
      return () => cancelAnimationFrame(frame);
    },
  );

  function close(ids: readonly TabId[]) {
    const closing = props.sending ? ids.filter((id) => id !== null) : ids;
    if (!closing.length) return;
    props.onCloseTabs(closing);
    requestAnimationFrame(() => {
      if (list?.isConnected && document.activeElement === document.body) selectedTab()?.focus();
    });
  }
  function select(id: TabId | undefined) {
    if (id === undefined) return;
    props.onSelect(id);
    tabRow.tab(studioTabKey(id))?.querySelector<HTMLElement>("[role=tab]")?.focus({ preventScroll: true });
  }
  function move(id: TabId, target: TabId) {
    if (!props.tabs.includes(id)) return;
    props.onMoveTab(id, target);
    props.onSelect(id);
    requestAnimationFrame(() => {
      if (list?.isConnected && props.selected === id) selectedTab()?.focus({ preventScroll: true });
    });
  }
  function findDrop(time: number) {
    if (!dragging || !list) return;
    const x = dragging.x + dragging.delta;
    tabRow.scrollAtEdge(x, time);
    const { left, right } = list.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.max(left + 1, Math.min(x, right - 1)), dragging.top);
    const key = hit?.closest<HTMLElement>(".studio-tab")?.dataset.tabId;
    const target = props.tabs.find((id) => studioTabKey(id) === key);
    if (target === undefined || target === dragging.id) setDrop(undefined);
    else if (drop()?.id !== target) {
      setDrop({ id: target, side: props.tabs.indexOf(dragging.id) < props.tabs.indexOf(target) ? "end" : "start" });
    }
  }
  function scrollDuringDrag(time: number) {
    if (!dragging) return;
    findDrop(time);
    dragging.frame = requestAnimationFrame(scrollDuringDrag);
  }
  function onDragKey(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cancelDrag();
  }
  const pointer = createPointerDrag({
    axis: "x",
    rootClass: "studio-moving-tab",
    onStart: () => window.addEventListener("keydown", onDragKey, true),
    onMove: (delta) => {
      if (!dragging || (!dragging.frame && Math.abs(delta) < 5)) return;
      dragging.delta = delta;
      if (!dragging.frame) scrollDuringDrag(performance.now());
    },
    onEnd: (delta) => {
      window.removeEventListener("keydown", onDragKey, true);
      if (!dragging) return;
      if (dragging.frame) {
        cancelAnimationFrame(dragging.frame);
        dragging.delta = delta;
        findDrop(performance.now());
        const target = drop();
        if (target) move(dragging.id, target.id);
      }
      dragging = undefined;
      setDrop(undefined);
    },
  });
  function cancelDrag() {
    if (dragging) cancelAnimationFrame(dragging.frame);
    dragging = undefined;
    setDrop(undefined);
    pointer.cancel();
  }
  function startDrag(event: PointerEvent, id: TabId) {
    if (event.button !== 0 || !event.isPrimary || event.pointerType === "touch") return;
    dragging = { id, x: event.clientX, top: event.clientY, delta: 0, frame: 0 };
    pointer.begin(event);
  }
  return (
    <Tabs.List
      ref={list}
      class="studio-tab-list panel-tab-row no-drag"
      aria-label={t("app.gameStudio.projects")}
      data-fade-start={fadeStart()}
      data-fade-end={fadeEnd()}
    >
      <For each={props.tabs}>
        {(id, index) => {
          const selected = () => props.selected === id;
          const selectedMark = () => (selected() ? "" : undefined);
          const name = () =>
            id === null ? t("app.gameStudio.newProject") : (names().get(id) ?? t("app.gameStudio.myGame"));
          const title = () => t("browser.tab.closeNamed", { name: name() });
          const key = studioTabKey(id);
          const left = () => props.tabs.slice(0, index());
          const right = () => props.tabs.slice(index() + 1);
          const others = () => props.tabs.filter((other) => other !== id);
          const canClose = () => id !== null || !props.sending;
          const tabIndex = () => (selected() ? 0 : -1);
          const onKey = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.metaKey || event.isComposing) return;
            const key = event.key;
            if (!["ArrowLeft", "ArrowRight", "Home", "End", "Backspace", "Delete", "Enter", " "].includes(key)) return;
            event.preventDefault();
            event.stopPropagation();
            if (key === "Delete" || key === "Backspace") return close([id]);
            if (key === "Enter" || key === " ") return select(id);
            if (key === "Home") return select(props.tabs[0]);
            if (key === "End") return select(props.tabs[props.tabs.length - 1]);
            const forward = (key === "ArrowRight") !== list?.matches(":dir(rtl)");
            const next = index() + (forward ? 1 : -1);
            if (event.altKey && event.shiftKey) {
              const target = props.tabs[next];
              if (target !== undefined) move(id, target);
            } else {
              select(props.tabs[(next + props.tabs.length) % props.tabs.length]);
            }
          };
          const dropSide = () => (drop()?.id === id ? drop()?.side : undefined);
          return (
            <ContextMenu.Root modal={false}>
              <ContextMenu.Trigger
                role="presentation"
                class="side-panel-tab studio-tab"
                data-tab-id={key}
                data-selected={selectedMark()}
                data-drop={dropSide()}
                onAuxClick={(event: MouseEvent) => {
                  if (event.button !== 1) return;
                  event.preventDefault();
                  close([id]);
                }}
              >
                <Tabs.Trigger
                  as="button"
                  value={key}
                  class={buttonVariants({ variant: "ghost", class: "side-panel-tab-select" })}
                  title={name()}
                  aria-label={name()}
                  tabindex={tabIndex()}
                  aria-controls={studioPanelId(id)}
                  aria-keyshortcuts="Delete Backspace"
                  onPointerDown={(event: PointerEvent) => startDrag(event, id)}
                  onKeyDown={onKey}
                  onClick={() => select(id)}
                >
                  <span class="side-panel-tab-label" dir="auto">
                    {name()}
                  </span>
                </Tabs.Trigger>
                <Button
                  type="button"
                  variant="ghost"
                  class="side-panel-tab-close studio-tab-close"
                  title={title()}
                  tabindex={-1}
                  aria-hidden="true"
                  disabled={!canClose()}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => close([id])}
                >
                  <span class="side-panel-tab-icon">
                    <Show when={id === null} fallback={<Gamepad aria-hidden="true" />}>
                      <PencilLine aria-hidden="true" />
                    </Show>
                  </span>
                  <X class="side-panel-tab-x" aria-hidden="true" />
                </Button>
              </ContextMenu.Trigger>
              <ContextMenu.Portal>
                <ContextMenu.Content class="ui-action-menu studio-tab-menu" aria-label={name()}>
                  <Show when={id !== null && props.onRenameTab}>
                    <ContextMenu.Item onSelectAfterClose={() => id !== null && props.onRenameTab?.(id)}>
                      <Pencil class="agent-context-icon size-4" aria-hidden="true" />
                      <span>{t("common.rename")}</span>
                    </ContextMenu.Item>
                  </Show>
                  <Show when={id !== null && props.onDeleteTab}>
                    <ContextMenu.Item
                      class="ui-action-menu-danger"
                      onSelectAfterClose={() => id !== null && props.onDeleteTab?.(id)}
                    >
                      <Trash2 class="agent-context-icon size-4" aria-hidden="true" />
                      <span>{t("common.delete")}</span>
                    </ContextMenu.Item>
                  </Show>
                  <Show when={id !== null && (props.onRenameTab || props.onDeleteTab)}>
                    <ContextMenu.Separator />
                  </Show>
                  <TabCloseMenu
                    nested={false}
                    onClose={() => close([id])}
                    onCloseOthers={() => close(others())}
                    onCloseLeft={() => close(left())}
                    onCloseRight={() => close(right())}
                    hasOthers={props.tabs.length > 1}
                    hasLeft={index() > 0}
                    hasRight={index() < props.tabs.length - 1}
                  />
                </ContextMenu.Content>
              </ContextMenu.Portal>
            </ContextMenu.Root>
          );
        }}
      </For>
    </Tabs.List>
  );
}
