"use dom";

import { cleanEmailHtml, EMAIL_CID_ATTRIBUTE, emailHtmlDocument } from "@openbot/brand/email-html";
import { useEffect, useMemo, useRef } from "react";

interface ReaderProps {
  source: string;
  title: string;
  showPictures: boolean;
  onSize: (height: number, remote: boolean) => Promise<void>;
  onLink: (url: string) => Promise<void>;
  onInline: (contentId: string) => Promise<string | null>;
  dom?: import("expo/dom").DOMProps;
}

const MAX_PAGE_HEIGHT = 100_000;
const MIN_SCALE = 0.25;

const PHONE_STYLE = [
  "html{overflow:hidden;-webkit-text-size-adjust:100%}",
  "body{padding:0;font-size:16px;overflow-wrap:anywhere}",
  "body,table,td,div{min-width:0!important}",
  "table,div{max-width:100%}",
  "img{max-width:100%!important;height:auto}",
  "img:not([src]){display:none!important}",
  "a:has(>[data-picture-label]:only-child){color:#64748b;font-weight:600}",
  "pre{white-space:pre-wrap;overflow-wrap:anywhere}",
  "body>p,body>pre{margin-inline:12px}",
].join("");

function observeSize(element: HTMLIFrameElement, page: Document, report: (height: number) => void) {
  const root = page.documentElement;
  let lastHeight = -1;
  let lastWidth = 0;
  const measure = () => {
    const width = window.innerWidth;
    if (!width || !page.defaultView) return;
    if (lastWidth !== width) {
      element.style.width = `${width}px`;
      lastWidth = width;
    }
    const fullWidth = Math.max(element.clientWidth, root.scrollWidth);
    const scale = width / fullWidth;
    if (scale < MIN_SCALE) return report(-1);
    if (fullWidth > element.clientWidth) element.style.width = `${fullWidth}px`;
    const height = Math.ceil(root.getBoundingClientRect().height);
    if (height > MAX_PAGE_HEIGHT) return report(-1);
    element.style.transform = `scale(${scale})`;
    element.style.height = `${height}px`;
    const fitted = Math.ceil(height * scale);
    if (fitted === lastHeight) return;
    lastHeight = fitted;
    report(fitted);
  };
  const observer = new ResizeObserver(measure);
  observer.observe(root);
  window.addEventListener("resize", measure);
  page.addEventListener("load", measure, true);
  page.addEventListener("error", measure, true);
  measure();
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", measure);
    page.removeEventListener("load", measure, true);
    page.removeEventListener("error", measure, true);
  };
}

export default function EmailReader({ source, title, showPictures, onSize, onLink, onInline }: ReaderProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const cleanup = useRef<() => void>(undefined);
  useEffect(() => () => cleanup.current?.(), []);
  const pictures = useMemo(() => new Map<string, Promise<string | null>>(), []);
  const content = useMemo(() => {
    if (!source) return null;
    const clean = cleanEmailHtml(source, showPictures);
    return { html: emailHtmlDocument(clean, showPictures), remote: clean.remote };
  }, [source, showPictures]);
  if (!content) return null;

  const loaded = () => {
    cleanup.current?.();
    const element = frame.current;
    const page = element?.contentDocument;
    const view = page?.defaultView;
    if (!element || !page?.body || !view) return;
    const style = page.createElement("style");
    style.textContent = PHONE_STYLE;
    page.head.append(style);
    const follow = (event: MouseEvent) => {
      const target = event.target;
      const link = target instanceof view.Element && target.closest("a[href],area[href]");
      if (!link) return;
      event.preventDefault();
      const url = link.getAttribute("href")?.trim();
      if (event.isTrusted && url) void onLink(url);
    };
    page.addEventListener("click", follow, true);
    const images = Array.from(page.querySelectorAll<HTMLImageElement>("img:not([src])"));
    const inline: HTMLImageElement[] = [];
    for (const image of images) {
      if (image.hasAttribute(EMAIL_CID_ATTRIBUTE)) inline.push(image);
      else if (image.alt) {
        const label = page.createElement("span");
        label.dataset.pictureLabel = "";
        label.textContent = image.alt;
        image.replaceWith(label);
      } else image.remove();
    }
    let pending = inline.length;
    const stop = observeSize(element, page, (height) => {
      if (height !== 0 || !pending) void onSize(height, content.remote);
    });
    let active = true;
    cleanup.current = () => {
      active = false;
      stop();
      page.removeEventListener("click", follow, true);
    };
    const loadPictures = async () => {
      for (const image of inline) {
        const id = image.getAttribute(EMAIL_CID_ATTRIBUTE) ?? "";
        const picture = pictures.get(id) ?? onInline(id);
        pictures.set(id, picture);
        const uri = await picture;
        if (!active) return;
        pending--;
        if (uri) {
          image.loading = "eager";
          image.src = uri;
        } else image.replaceWith(image.alt);
      }
    };
    void loadPictures();
  };

  return (
    <iframe
      ref={frame}
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      title={title}
      srcDoc={content.html}
      onLoad={loaded}
      style={{ position: "fixed", top: 0, left: 0, width: "100%", height: 1, border: 0, transformOrigin: "top left" }}
    />
  );
}
