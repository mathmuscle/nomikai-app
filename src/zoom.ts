/** Above this the page counts as zoomed in. Safari can report 1.0000001 and the like at normal size. */
const ZOOMED = 1.01;

/**
 * Stops pinches from zooming the page in, but always lets a zoomed page be pinched back.
 *
 * iOS Safari ignores user-scalable=no, so pinches are stopped by touch-action (styles.css) and here.
 * Safari can still end up zoomed in some other way, and blocking pinches then would leave the page stuck.
 * So while it is zoomed, <html> has the class "zoomed" and pinches go through.
 */
export function installZoomGuard(win: Window) {
  const doc = win.document;
  const zoomed = () => (win.visualViewport?.scale ?? 1) > ZOOMED;
  const mark = () => doc.documentElement.classList.toggle("zoomed", zoomed());
  mark();
  win.visualViewport?.addEventListener("resize", mark);

  // Decided once per pinch, so pinching back isn't cut off as the page reaches normal size.
  let allowed = false;
  doc.addEventListener(
    "gesturestart",
    (e) => {
      allowed = zoomed();
      if (!allowed) e.preventDefault();
    },
    { passive: false },
  );
  doc.addEventListener(
    "gesturechange",
    (e) => {
      if (!allowed) e.preventDefault();
    },
    { passive: false },
  );
}
