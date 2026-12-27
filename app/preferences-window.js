const { BrowserWindow, nativeTheme, systemPreferences } = require("electron");
const path = require("node:path");
const os = require("node:os");

// Paint the whole strip in CSS, including the area behind Electron's buttons.
function captionSymbols() {
  if (nativeTheme.shouldUseHighContrastColors)
    return systemPreferences.getColor("window-text");
  return nativeTheme.shouldUseDarkColors ? "#fff8f1" : "#301d2a";
}

module.exports = function preferencesWindow(bar, screen, title) {
  const area = screen.getDisplayMatching(bar.getBounds()).workArea;
  const width = Math.min(780, area.width);
  const height = Math.min(710, area.height);
  const win = new BrowserWindow({
    title,
    x: area.x + Math.floor((area.width - width) / 2),
    y: area.y + Math.floor((area.height - height) / 2),
    width,
    height,
    minWidth: Math.min(480, width),
    minHeight: Math.min(420, height),
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === "win32" && {
      titleBarStyle: "hidden",
      titleBarOverlay: {
        height: 44,
        color: "#00000000",
        symbolColor: captionSymbols(),
      },
    }),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
    },
  });
  win.setMenu(null);
  if (process.platform === "win32") {
    const updateCaption = () =>
      win.setTitleBarOverlay({ symbolColor: captionSymbols() });
    nativeTheme.on("updated", updateCaption);
    win.once("closed", () => nativeTheme.off("updated", updateCaption));
  }
  win.setContentProtection(true);
  win.on("page-title-updated", (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  win.webContents.on("render-process-gone", () => win.destroy());
  try {
    if (process.platform === "darwin") win.setVibrancy("sidebar");
    if (
      process.platform === "win32" &&
      Number(os.release().split(".")[2]) >= 22621
    )
      win.setBackgroundMaterial("mica");
  } catch {
    // Compositing can be disabled by the desktop or a remote session.
    win.setBackgroundColor("#f8f6f5");
  }
  return win;
};
