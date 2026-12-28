import { describe, expect, it } from "vitest";
import { installZoomGuard } from "./zoom";

function setup(scale = 1) {
  const viewport = Object.assign(new EventTarget(), { scale });
  const classes = new Set<string>();
  const classList = { toggle: (name: string, on: boolean) => void (on ? classes.add(name) : classes.delete(name)) };
  const document = Object.assign(new EventTarget(), { documentElement: { classList } });
  installZoomGuard({ document, visualViewport: viewport } as unknown as Window);
  return {
    classes,
    zoomTo(next: number) {
      viewport.scale = next;
      viewport.dispatchEvent(new Event("resize"));
    },
    /** True when the page stopped the event. */
    blocks: (type: string) => !document.dispatchEvent(new Event(type, { cancelable: true })),
  };
}

describe("zoom guard", () => {
  it("blocks pinches at normal size", () => {
    const page = setup();
    expect(page.blocks("gesturestart")).toBe(true);
    expect(page.blocks("gesturechange")).toBe(true);
    expect(page.classes.has("zoomed")).toBe(false);
  });

  it("lets a zoomed page be pinched back to normal size, then blocks again", () => {
    const page = setup();
    page.zoomTo(1.8);
    expect(page.classes.has("zoomed")).toBe(true);
    expect(page.blocks("gesturestart")).toBe(false);
    page.zoomTo(1);
    expect(page.blocks("gesturechange")).toBe(false); // still the same pinch
    expect(page.classes.has("zoomed")).toBe(false);
    expect(page.blocks("gesturestart")).toBe(true);
  });

  it("notices a page that opens already zoomed", () => {
    expect(setup(2).classes.has("zoomed")).toBe(true);
  });
});
