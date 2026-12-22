"use strict";

// BI-149 — opening a file while the window is MINIMISED must not leave it blank.
//
// A minimised window reports a 0x0 content area, and coming back from the taskbar fires no
// "resize" (measured on the real app: 0 events). The tab created meanwhile was laid out at
// 0x0 — the strip with it — and nothing ever laid them out again: the window came back
// showing only its background colour until the user happened to resize it.
//
// The shipped TabbedWindow (constructor included) runs here on a fake BaseWindow that behaves
// that way. The real thing is e2e/open-minimized.e2e.js.
//
// Run:  node desktop/test/tabs-minimized.test.js      (or: npm test -- tabs-minimized)

const path = require("path");
const Module = require("module");
const { EventEmitter } = require("events");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a === b) pass++;
  else {
    fail++;
    process.stderr.write(`FAIL ${name}\n  expected ${b}\n  actual   ${a}\n`);
  }
}

class FakeWC extends EventEmitter {
  loadFile() {}
  send() {}
  isDestroyed() { return false; }
  isLoading() { return false; }
  focus() {}
  close() {}
}
class FakeView {
  constructor() { this.webContents = new FakeWC(); this.bounds = null; this.history = []; }
  setBounds(b) { this.bounds = b; this.history.push(b); }
}
class FakeBase extends EventEmitter {
  constructor() {
    super();
    this.size = { width: 1200, height: 800 };
    this.min = false;
    this.calls = [];
    this.contentView = { addChildView() {}, removeChildView() {} };
  }
  getContentBounds() { return this.min ? { x: 0, y: 0, width: 0, height: 0 } : { x: 0, y: 0, ...this.size }; }
  getNormalBounds() { return { x: 0, y: 0, ...this.size }; }
  isDestroyed() { return false; }
  isMinimized() { return this.min; }
  isMaximized() { return false; }
  isFullScreen() { return false; }
  setTitle() {}
  minimize() { this.min = true; this.emit("minimize"); }
  restore() { this.calls.push("restore"); this.min = false; this.emit("restore"); }
  show() { this.calls.push("show"); this.min = false; }
  focus() { this.calls.push("focus"); }
}

const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === "electron") return { BaseWindow: FakeBase, WebContentsView: FakeView, screen: {} };
  return origLoad.call(this, request, ...rest);
};
const Tabs = require(path.join(__dirname, "..", "src", "tabs.js"));
Module._load = origLoad;
Tabs.configure({
  RENDERER: "/renderer",
  docPreload: "p.js",
  shellPreload: "s.js",
  viewPreload: "v.js",
  hardenNav() {},
  attachContextMenu() {},
  sendFileToView() {},
  sendFileToPane() {},
  sendCombineToView() {},
  isQuitting: () => false,
});

const wh = (b) => (b ? [b.width, b.height] : null);
const STRIP = [1200, 40];
const DOC = [1200, 760];

function minimisedOpen() {
  const w = new Tabs.TabbedWindow();
  w.createTab({ openPath: "a.pdf" });
  w.base.minimize();
  const tab = w.createTab({ openPath: "b.pdf" });
  return { w, tab };
}

{
  const w = new Tabs.TabbedWindow();
  const t = w.createTab({ openPath: "a.pdf" });
  check("control: an ordinary window lays out strip and document", [wh(w.strip.bounds), wh(t.view.bounds)], [STRIP, DOC]);
}
{
  const { w, tab } = minimisedOpen();
  check("while minimised nothing is ever set to 0x0", [...w.strip.history, ...tab.view.history].filter((b) => !b.width || !b.height).length, 0);
  check("…and the strip keeps the bounds it had", wh(w.strip.bounds), STRIP);
}
// Which event announces the return depends on the state it returns in: any one must do.
for (const ev of ["restore", "maximize", "show"]) {
  const { w, tab } = minimisedOpen();
  w.base.min = false;
  w.base.emit(ev);
  check(`coming back through "${ev}" lays out the new tab and the strip`, [wh(tab.view.bounds), wh(w.strip.bounds)], [DOC, STRIP]);
}
{
  const { w, tab } = minimisedOpen();
  w.base.calls.length = 0;
  w.focus(); // what openPathInApp does right after createTab
  check("focus() RESTORES a minimised window (show() alone drops 'maximised')", w.base.calls[0], "restore");
  check("…and the tab is laid out", wh(tab.view.bounds), DOC);
  w.base.calls.length = 0;
  w.focus();
  check("focus() on a window that is not minimised never calls restore (it would un-maximise it)", w.base.calls, ["show", "focus"]);
}

console.log(`\ntabs-minimized: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
