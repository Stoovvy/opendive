// Only restore a window we parked ourselves. User-initiated hides take priority.
class Visibility {
  constructor(win, excluded = false) {
    this.excluded = excluded;
    this.win = win;
  }
  // Automatic listening can hand focus back before the first paint. Keep it.
  showOnReady(activate, listening) {
    if (!listening) return activate();
    if (!this.parked && !this.win.isDestroyed() && !this.win.isVisible())
      this.win.showInactive();
  }
  // Keep Stop clickable even when the driver needs Escape in the same
  // batch. Only move our own overlay. Cua still owns actual hit testing.
  avoid(actions, window, area, focused = () => this.win.isFocused()) {
    const win = this.win;
    if (win.isDestroyed() || !win.isVisible() || focused()) return;
    const { x, y, width, height } = win.getBounds();
    const points = [];
    for (const a of actions) {
      const xy =
        a.drag ||
        a.hover ||
        Object.values(a)[0].point ||
        (a.scroll && [a.scroll.x, a.scroll.y]);
      if (!xy) continue;
      for (let i = 0; i < xy.length; i += 2)
        points.push([
          window.x + (xy[i] * window.width) / 1000,
          window.y + (xy[i + 1] * window.height) / 1000,
        ]);
    }
    const covers = (top) =>
      points.some(
        ([px, py]) =>
          px >= x - 16 &&
          px < x + width + 16 &&
          py >= top - 16 &&
          py < top + height + 16,
      );
    if (!covers(y)) return;
    const next = [area.y, area.y + area.height - height].find(
      (top) => !covers(top),
    );
    if (next === undefined) return;
    win.setPosition(x, next);
    return () => {
      if (win.isDestroyed() || focused()) return;
      const current = win.getBounds();
      if (current.x === x && current.y === next) win.setPosition(x, y);
    };
  }
  park(point) {
    // Leave Stop visible during captures. A physical click behind the bar
    // must still reach its target. Never park an explicitly focused bar.
    if (this.excluded && !point) return false;
    if (this.win.isDestroyed() || !this.win.isVisible() || this.win.isFocused())
      return false;
    if (point) {
      const b = this.win.getBounds();
      if (
        point.x < b.x ||
        point.y < b.y ||
        point.x >= b.x + b.width ||
        point.y >= b.y + b.height
      )
        return false;
    }
    this.parked = true;
    this.win.hide();
    return true;
  }
  // Temporarily reveal a bar we hid for capture. Hide it again before
  // rechecking the target, unless the user has taken focus.
  review(visible) {
    if (!this.parked || this.win.isDestroyed()) return;
    if (visible) this.win.showInactive();
    else if (!this.win.isFocused()) this.win.hide();
  }
  restore() {
    if (!this.parked) return;
    this.parked = false;
    if (!this.win.isDestroyed() && !this.win.isVisible())
      this.win.showInactive();
  }
}

function watchActiveWindow(
  win,
  onActive,
  intervalMs = 200,
  focused = () => win.isFocused(),
) {
  const timer = setInterval(() => {
    if (win.isDestroyed()) {
      clearInterval(timer);
      return;
    }
    if (!focused()) onActive();
  }, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

module.exports = { Visibility, watchActiveWindow };
