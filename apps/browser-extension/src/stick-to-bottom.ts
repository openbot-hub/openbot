const END_SLACK = 24;
const ROUNDING_PX = 1;
const NUDGE_MS = 1000;

export interface StickToBottom {
  follow: () => void;
  stop: () => void;
}

export function stickToBottom(list: HTMLElement): StickToBottom {
  let following = true;
  let lastTop = list.scrollTop;
  let nudge: ReturnType<typeof setTimeout> | undefined;
  const fromEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight;
  const setFollowing = (next: boolean) => {
    clearTimeout(nudge);
    following = next;
    list.style.overflowAnchor = next ? "none" : "";
  };
  const goToEnd = () => {
    list.scrollTop = list.scrollHeight;
    lastTop = list.scrollTop;
  };
  const keepUp = () => {
    if (following) goToEnd();
  };
  const leave = () => {
    setFollowing(false);
    nudge = setTimeout(() => {
      if (fromEnd() <= END_SLACK) setFollowing(true);
    }, NUDGE_MS);
  };
  const onScroll = () => {
    const top = list.scrollTop;
    const movedUp = lastTop - top;
    if (movedUp > 0 && movedUp <= ROUNDING_PX) return;
    lastTop = top;
    if (movedUp > 0 && fromEnd() > ROUNDING_PX) leave();
    else if (fromEnd() <= END_SLACK) setFollowing(true);
  };
  const resize = new ResizeObserver(keepUp);
  const watchRows = () => {
    for (const row of list.children) resize.observe(row);
  };
  const rows = new MutationObserver(() => {
    watchRows();
    keepUp();
  });
  setFollowing(true);
  resize.observe(list);
  watchRows();
  rows.observe(list, { childList: true });
  list.addEventListener("scroll", onScroll, { passive: true });
  return {
    follow: () => {
      setFollowing(true);
      goToEnd();
    },
    stop: () => {
      clearTimeout(nudge);
      list.removeEventListener("scroll", onScroll);
      rows.disconnect();
      resize.disconnect();
    },
  };
}
