import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { earlyPayloadFor } from "../scripts/injector.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const injectorPath = path.resolve(here, "../scripts/injector.mjs");
const source = await fs.readFile(injectorPath, "utf8");

function createFixture() {
  const observers = [];
  const timers = new Map();
  let nextTimer = 1;
  const markers = { shell: false, modernShell: false, sidebar: false, main: false, applicationMenu: false };
  const context = {
    window: { installs: [] },
    document: {
      documentElement: { dataset: {} },
      body: {},
      querySelector(selector) {
        if (selector === "main[data-app-shell-main-surface]") return markers.modernShell ? {} : null;
        if (selector === "main.main-surface") return markers.shell ? {} : null;
        if (selector === "main") return markers.main ? {} : null;
        if (selector === '[role="main"]') return null;
        if (selector === "aside.app-shell-left-panel") return markers.sidebar ? {} : null;
        return null;
      },
    },
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
        this.connected = true;
        observers.push(this);
      }
      observe() {}
      disconnect() { this.connected = false; }
    },
    setTimeout(callback) {
      const id = nextTimer++;
      timers.set(id, callback);
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  Object.defineProperty(context.document.documentElement.dataset, "codexWindowChrome", {
    get: () => markers.applicationMenu ? "application-menu" : undefined,
  });
  return { context, markers, observers };
}

const guarded = createFixture();
vm.runInNewContext(earlyPayloadFor('window.installs.push("guarded")', "guarded"), guarded.context);
assert.deepEqual(guarded.context.window.installs, [], "Auxiliary app targets must remain untouched.");
guarded.markers.main = true;
guarded.observers[0].callback([]);
assert.deepEqual(guarded.context.window.installs, [], "A generic main element must not identify an auxiliary window.");
guarded.markers.applicationMenu = true;
guarded.observers[0].callback([]);
assert.deepEqual(guarded.context.window.installs, ["guarded"], "The guarded payload should install in the Windows primary Codex window.");

const legacyShell = createFixture();
vm.runInNewContext(earlyPayloadFor('window.installs.push("legacy")', "legacy"), legacyShell.context);
legacyShell.markers.shell = true;
legacyShell.markers.sidebar = true;
legacyShell.observers[0].callback([]);
assert.deepEqual(legacyShell.context.window.installs, ["legacy"], "The previous Codex shell markers must remain supported.");

const modern = createFixture();
modern.markers.modernShell = true;
vm.runInNewContext(earlyPayloadFor('window.installs.push("modern")', "modern"), modern.context);
assert.deepEqual(modern.context.window.installs, ["modern"], "Current Codex surface must install with a collapsed sidebar.");

const generations = createFixture();
vm.runInNewContext(earlyPayloadFor('window.installs.push("old")', "old"), generations.context);
vm.runInNewContext(earlyPayloadFor('window.installs.push("new")', "new"), generations.context);
generations.markers.main = true;
generations.markers.applicationMenu = true;
for (const observer of generations.observers) observer.callback([]);
assert.deepEqual(
  generations.context.window.installs,
  ["new"],
  "A stale early script must yield to the newest watcher generation.",
);
assert.equal(generations.context.window.__CODEX_DREAM_SKIN_EARLY_APPLIED__, "new");

const registrationStart = source.indexOf("earlyScriptId = await registerEarlyPayload");
const evaluateStart = source.indexOf("await session.evaluate(earlyPayloadFor", registrationStart);
const probeStart = source.indexOf("const probe = await waitForCodexProbe", registrationStart);
assert.ok(registrationStart >= 0 && evaluateStart > registrationStart && probeStart > evaluateStart,
  "New targets must register and run the early payload before full shell probing.");
assert.match(source, /if \(earlyInjectionFallback\) attachLoadFallback\(/,
  "Load-event reinjection must be attached only when early injection falls back.");
assert.match(source, /if \(!fallbackTargets\.get\(id\)\) return;/,
  "Fallback listeners must stay inert after a successful early registration.");
assert.match(source, /Page\.removeScriptToEvaluateOnNewDocument/,
  "Watcher shutdown and theme refresh must unregister persistent Page scripts.");

console.log("PASS: Windows early injection is shell-guarded, generation-safe, ordered before probing, and fallback-scoped.");
