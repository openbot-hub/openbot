export const PREVIEW_LAYOUT_EVENT = "openbot-preview-layout";

export function announcePreviewLayout(preview: Element | undefined): void {
  preview?.dispatchEvent(new Event(PREVIEW_LAYOUT_EVENT));
}

export interface PreviewHeight {
  width: number;
  height: number;
  viewportSized?: boolean;
}

const REMEMBERED_HEIGHTS_LIMIT = 200;
const rememberedHeights = new Map<string, PreviewHeight>();

export function rememberPreviewHeight(page: string, size: PreviewHeight): void {
  if (size.width <= 0) return;
  rememberedHeights.delete(page);
  rememberedHeights.set(page, size);
  if (rememberedHeights.size <= REMEMBERED_HEIGHTS_LIMIT) return;
  const oldest = rememberedHeights.keys().next();
  if (!oldest.done) rememberedHeights.delete(oldest.value);
}

export function rememberedPreviewHeight(page: string, width: number): PreviewHeight | undefined {
  const size = rememberedHeights.get(page);
  return size?.width === width ? size : undefined;
}
