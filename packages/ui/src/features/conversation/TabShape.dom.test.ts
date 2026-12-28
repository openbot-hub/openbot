import { render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TabShape } from "./TabShape";

function flushFrames(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 40));
}

describe("TabShape", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("ignores unrelated descendant style mutations and skips redundant CSS writes when unchanged", async () => {
    const header = document.createElement("header");
    header.className = "conversation-header";
    const tab = document.createElement("button");
    tab.className = "conversation-title";
    tab.setAttribute("data-tab", "");
    tab.setAttribute("data-selected", "");
    const avatar = document.createElement("span");
    avatar.className = "agent-avatar";
    tab.appendChild(avatar);
    const actions = document.createElement("div");
    actions.className = "conversation-header-actions";
    const spinner = document.createElement("span");
    spinner.className = "ui-spinner";
    actions.appendChild(spinner);
    header.appendChild(tab);
    header.appendChild(actions);
    document.body.appendChild(header);

    Object.defineProperty(header, "offsetWidth", { configurable: true, value: 800 });
    Object.defineProperty(header, "clientWidth", { configurable: true, value: 800 });
    Object.defineProperty(header, "clientLeft", { configurable: true, value: 0 });
    Object.defineProperty(header, "clientTop", { configurable: true, value: 0 });
    Object.defineProperty(tab, "offsetParent", { configurable: true, value: header });

    const headerRect = new DOMRect(0, 0, 800, 38);
    const tabRect = new DOMRect(12, 4, 140, 34);
    const headerRectSpy = vi.spyOn(header, "getBoundingClientRect").mockReturnValue(headerRect);
    const tabRectSpy = vi.spyOn(tab, "getBoundingClientRect").mockReturnValue(tabRect);

    const view = render(
      () =>
        TabShape({
          selected: ".conversation-title[data-tab][data-selected]",
          sized: ".conversation-title",
        }),
      { container: header },
    );

    const shape = header.querySelector<HTMLSpanElement>(".tab-shape");
    expect(shape).not.toBeNull();
    if (!shape) throw new Error("Missing tab shape");
    Object.defineProperty(shape, "offsetParent", { configurable: true, value: header });
    const shapeRectSpy = vi.spyOn(shape, "getBoundingClientRect").mockReturnValue(tabRect);
    const setPropertySpy = vi.spyOn(shape.style, "setProperty");

    header.setAttribute("data-model-fit", "short");
    await flushFrames();

    expect(shape?.style.getPropertyValue("--tab-shape-left")).toBe("12px");
    expect(shape?.style.getPropertyValue("--tab-shape-right")).toBe("648px");
    expect(shape?.dataset.hidden).toBeUndefined();

    headerRectSpy.mockClear();
    tabRectSpy.mockClear();
    shapeRectSpy.mockClear();
    setPropertySpy.mockClear();

    for (let i = 0; i < 20; i += 1) {
      avatar.style.transform = `scale(${1 + i * 0.01})`;
      spinner.style.transform = `rotate(${i * 15}deg)`;
    }
    await flushFrames();

    expect(headerRectSpy).not.toHaveBeenCalled();
    expect(tabRectSpy).not.toHaveBeenCalled();
    expect(shapeRectSpy).not.toHaveBeenCalled();
    expect(setPropertySpy).not.toHaveBeenCalled();

    header.setAttribute("data-model-fit", "icon");
    await flushFrames();

    expect(shapeRectSpy).not.toHaveBeenCalled();
    expect(setPropertySpy).not.toHaveBeenCalled();

    view.unmount();
  });
});
