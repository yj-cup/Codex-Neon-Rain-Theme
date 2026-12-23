import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const windowsRoot = path.resolve(here, "..");
const template = await fs.readFile(path.join(windowsRoot, "assets", "renderer-inject.js"), "utf8");
const css = await fs.readFile(path.join(windowsRoot, "assets", "dream-skin.css"), "utf8");
const injectorSource = await fs.readFile(path.join(windowsRoot, "scripts", "injector.mjs"), "utf8");
const buildPayload = (config = {}) => template
  .replace("__DREAM_CSS_JSON__", JSON.stringify(".fixture { color: blue; }"))
  .replace("__DREAM_ART_JSON__", JSON.stringify("data:image/png;base64,AA=="))
  .replace("__DREAM_THEME_JSON__", JSON.stringify(config));
const payload = buildPayload();

assert.doesNotMatch(
  css,
  /main\.dream-shell-main\s*>\s*header\.app-header-tint\s*\{[^}]*\b(?:position|z-index)\s*:/,
  "The skin must preserve Codex's native fixed header so the side-panel toggle remains reachable.",
);

assert.match(css, /\[class\*="_ApplicationMenuTopBar_"\]/, "The skin must still support the legacy Codex application menu class.");
const windowsMenu = css.split("}").find(rule => rule.includes('[class~="h-(--app-shell-application-menu-height)"]')) ?? "";
assert.match(windowsMenu, /background:\s*var\(--dream-canvas\)/, "The Windows menu needs a dark background without h-toolbar-sm.");
assert.match(windowsMenu, /:is\(button, svg\)[^{]*\{[^}]*text-shadow:/, "Menu controls must retain the theme's text shadow.");

assert.match(css, /\[class\*="_MainContentSurface_"\]/, "The skin must clear the current Codex opaque route surface.");
assert.match(css, /var\(--dream-surface-raised\) 70%, var\(--dream-text\)/, "The composer must use a lifted glass tint.");
assert.match(css, /backdrop-filter: blur\(8px\) saturate\(1\.05\) brightness\(1\.15\)/, "The composer must show the wallpaper through the glass.");
assert.match(css, /\[class\*="_ComposerLayoutRoot_"\]/, "The composer selector must match the current Codex layout class.");
const threadInset = css.split("}").find(rule => rule.includes('pt-(--app-shell-header-height)')) ?? "";
assert.match(threadInset, /> \[data-app-shell-main-pane\]:has\(\.thread-scroll-container\[data-app-action-timeline-scroll\]\.dream-wide-timeline\)/);
assert.match(threadInset, /margin-top: calc\(-1 \* var\(--app-shell-header-height\)\)/);
assert.match(threadInset, /& \.thread-scroll-container\[data-app-action-timeline-scroll\]\.dream-wide-timeline\s*\{\s*padding-top: calc\(var\(--app-shell-header-height\) \+ var\(--body-y,/);
assert.match(threadInset, /scroll-padding-top: calc\(var\(--app-shell-header-height\)/);
assert.doesNotMatch(css, /dream-thread-top-fade|dream-hide-image-edge/, "Keep messages and images visible as they pass the title.");

const shellBacking = css.split("}").find(rule => rule.includes("[data-app-shell-surface-backing=")) ?? "";
assert.match(shellBacking, /dream-home-shell/);
assert.match(shellBacking, /dream-task-ambient/);
assert.match(shellBacking, /&,\s*&\[data-app-shell-surface-backing\]::before\s*\{\s*background: transparent !important/,
  "Clear both the native backing and the pseudo-element used by newer Codex builds.");

const settingsGlass = css.split("}").find(rule => rule.includes("[data-settings-panel]")) ?? "";
assert.match(settingsGlass, /main\.dream-shell-main:has\([^{}]+\)::after/);
assert.match(settingsGlass, /:not\(\.settings-dialog-content, \[role="dialog"\] \*\)/);
assert.match(settingsGlass, /inset: 0;\s*z-index: -1;\s*pointer-events: none;/);
assert.match(settingsGlass, /background: color-mix\([^;]+transparent\)/);
assert.match(settingsGlass, /backdrop-filter: blur\(/);
assert.match(css, /\[data-settings-panel\][^{}]+\{\s*&,\s*& > \.bg-surface\.flex\.justify-end\.px-panel\s*\{\s*background: transparent !important/);

assert.match(css, /main\.dream-shell-main\s+\.bg-surface:has\(> \[data-profile-scroll\]\)\s*\{\s*background-color: transparent !important/);
const profileShowcase = css.split("}").find(rule => rule.includes("showcaseEmptyState-")) ?? "";
assert.match(profileShowcase, /\[data-profile-scroll\]\s+\[class~="group\/showcase"\]\s+\[class\*="showcaseEmptyState-"\]/);
assert.match(profileShowcase, /background-color: color-mix\([^;]+transparent\)/);
assert.match(profileShowcase, /backdrop-filter: blur\(8px\)/);

const chatComposer = css.split("}").find(rule => rule.includes("[data-chatgpt-composer]") && rule.includes("--composer-layout-surface-fill:")) ?? "";
assert.match(chatComposer, /--composer-layout-surface-fill: var\(--dream-immersive-composer\) !important/);
assert.match(chatComposer, /--composer-layout-surface-backdrop-filter: blur\(8px\)/);
assert.doesNotMatch(chatComposer, /border-radius:|overflow:/, "Preserve ChatGPT's single-line and attachment radii.");
const nativeComposer = css.split("}").find(rule => rule.includes('_ComposerLayoutRoot_') && rule.includes('data-composer-layout')) ?? "";
assert.match(nativeComposer, /:not\(\[data-chatgpt-composer\] \*, \[data-composer-surface-variant="inline"\]/);
assert.doesNotMatch(nativeComposer, /overflow:/, "Native inline controls and attachment scroll areas must keep their overflow.");
assert.match(css, /\[data-composer-body\]:not\(\[data-chatgpt-composer\] \*, \[data-composer-surface-variant="inline"\] \*\)/);

const utilityRail = css.split("}").find(rule => rule.includes("[data-composer-utility-rail]")) ?? "";
assert.match(utilityRail, /html\.codex-dream-skin main\.dream-shell-main \[data-composer-utility-rail\]\s*\{/);
assert.match(utilityRail, /background: color-mix\([^;]+transparent\) !important/, "Override the native inline project tint with glass.");
assert.match(utilityRail, /backdrop-filter: blur\(/, "Frost the wallpaper behind the host and project controls.");
assert.doesNotMatch(utilityRail, /\[data-composer-rail(?:-item)?\]|pointer-events:|position:|z-index:/);

assert.match(css, /div\[data-sticky="true"\][^}]*::before/, "The skin must clear the current Codex sticky route header backing.");
assert.doesNotMatch(css, /#root[^}]*::before/, "The skin must not place an overlay above the native application menu.");

const sidebarHover = css.match(/button:hover:not\([^{}]+/)?.[0] ?? "";
const nativeSidebarHighlight =
  /:is\(\[data-sidebar-nav-list\] \*, \[data-pinned-content-tab-drop-target\] \*\):not\(\[data-sidebar-project-kind\] \*\)/;
assert.match(
  sidebarHover,
  nativeSidebarHighlight,
  "Navigation and pinned rows must keep native hover styling alongside project rows.",
);
const sidebarSelection = css.match(/\[class~="bg-token-list-hover-background"\][^{}]+/)?.[0] ?? "";
for (const rule of [sidebarHover, sidebarSelection]) {
  assert.match(rule, /\[data-app-action-sidebar-project-row\],/);
  assert.match(rule, /\[data-app-action-sidebar-project-row\] button,/);
  assert.match(rule, /\[data-sidebar-primary-navigation\] button\[data-size="lg"\]\[data-variant="ghost"\]\[aria-haspopup="menu"\]/);
  assert.match(rule, /\.sidebar-item button\[data-block\]\[data-variant="ghost"\]\[aria-haspopup="menu"\]/,
    "Do not layer a theme fill over the profile button's native highlight.");
}
const pinnedStyle = css.split("}").find(rule => rule.includes('data-app-action-sidebar-section-heading="Projects"')) ?? "";
assert.match(pinnedStyle, /data-app-action-sidebar-section-heading="Recents"/);
assert.match(pinnedStyle, /\[data-app-action-sidebar-project-row\]:is\(:hover, \[aria-current="page"\]/);
assert.match(pinnedStyle, /nav\.sidebar-navigation:has\(\[data-settings-nav-scroll-container\]\)\s+\[role="link"\]:not\(\[data-settings-nav-scroll-container\] \*\):hover/);
assert.match(pinnedStyle, /background: var\(--color-background-secondary-ghost-hover/);
assert.match(pinnedStyle, /border-radius: var\(--radius-lg/);
assert.match(pinnedStyle, /box-shadow: none/);
assert.match(
  sidebarSelection,
  nativeSidebarHighlight,
  "Navigation and pinned rows must also keep native selection styling.",
);
assert.match(
  sidebarSelection,
  /\[data-app-action-sidebar-thread-row\]\s*,/,
  "Selected conversation rows must use native selection styling even inside a project.",
);

assert.match(
  css,
  /main\.dream-shell-main\s+\.messaging-root\.messaging-embedded:not\(\[data-floating\]\):has\(> \.workspace > main\.thread-pane\)\s*\{\s*&,[^{}]+\.messaging-embedded:not\(\[data-floating\]\) > \.thread-pane[^{}]*\{[^}]*background: transparent/,
  "The wallpaper must show through the embedded Dot conversation without styling floating chats.",
);

assert.match(
  css,
  /\[data-app-shell-workspace-layout\]:has\([^{}]+> \.workspace > main\.thread-pane\)\s*\{\s*&\s+\[aria-hidden="true"\]\.pointer-events-none\[class\*="--app-shell-content-fade,"\]\s*\{\s*background-image: none/,
  "The wallpaper must pass behind Dot's toolbar across both app shell layouts.",
);

assert.match(
  css,
  /\[class~="group\/orbit-profile"\][^{}]+\[class~="before:mask-content-safe-area"\]::before\s*\{[^}]*background-color: transparent/,
  "The native Dot avatar halo must leave the wallpaper visible.",
);

assert.match(
  css,
  /\.conversation-footer \[data-codex-composer-root\]\s+\[aria-hidden="true"\]\.pointer-events-none\.from-surface\.via-surface\s*\{[^}]*background-image: none/,
  "The Dot composer must blur the wallpaper rather than its opaque transcript backing.",
);

assert.match(
  css,
  /\.conversation-footer \[data-composer-layout\]\[data-composer-surface-variant\][^{]*\{[^}]*--composer-layout-surface-fill: var\(--dream-immersive-composer\)[^}]*backdrop-filter: blur\(8px\)/,
  "The Dot composer must use the shared glass tint and blur its backdrop.",
);

assert.doesNotMatch(
  css,
  /\.dream-home\s+\[data-testid=["']home-icon["']\]\s*\{[^}]*\bdisplay\s*:\s*none/i,
  "The skin must keep Codex's native home icon visible.",
);

assert.doesNotMatch(
  css,
  /\.dream-home-utility\s*\{/,
  "The skin must preserve the native project utility bar geometry.",
);

assert.doesNotMatch(
  css,
  /\.dream-home\s*>\s*div:first-child|--thread-content-max-width/,
  "The skin must not replace Codex's native home layout geometry.",
);

assert.doesNotMatch(
  injectorSource,
  /Boolean\(result\.hero\)/,
  "Verification must not require the removed custom home hero container.",
);

assert.match(
  injectorSource,
  /!result\.homePresent\s*\|\|\s*!result\.suggestionsPresent\s*\|\|\s*\(result\.cards\.length >= 2/,
  "Verification must accept Codex's native home geometry while validating visible suggestion cards.",
);

function createFixture({
  shellPresent,
  modernShell = false,
  hiddenShellBeforeVisible = false,
  mainPresent = shellPresent,
  sidebarPresent = shellPresent,
  staleSkin = false,
  homePresent = false,
  utilityPresent = false,
  shellAppearance = "dark",
  computedColorScheme = "",
  osAppearance = "light",
  analysisFixture = null,
}) {
  const nodes = new Map();
  const rootClasses = new Set(staleSkin ? ["codex-dream-skin"] : []);
  const rootStyles = new Map(staleSkin ? [["--dream-art", "url(\"blob:stale\")"]] : []);
  const revokedUrls = [];
  const observers = [];
  let objectUrlCount = 0;
  let hasMain = mainPresent;
  let hasSidebar = sidebarPresent;
  let root;

  const queueRootClassMutation = () => {
    for (const observer of observers) {
      if (observer.target !== root || !observer.options?.attributes) continue;
      if (observer.options.attributeFilter && !observer.options.attributeFilter.includes("class")) continue;
      observer.records.push({ type: "attributes", attributeName: "class", target: root });
    }
  };
  const makeClassList = (classes = new Set(), onMutation = () => {}) => ({
    add(...values) {
      let changed = false;
      for (const value of values) {
        if (!classes.has(value)) { classes.add(value); changed = true; }
      }
      if (changed) onMutation();
    },
    remove(...values) {
      let changed = false;
      for (const value of values) changed = classes.delete(value) || changed;
      if (changed) onMutation();
    },
    toggle(value, enabled) {
      const changed = enabled ? !classes.has(value) : classes.has(value);
      if (enabled) classes.add(value);
      else classes.delete(value);
      if (changed) onMutation();
    },
    contains(value) { return classes.has(value); },
  });

  root = {
    className: shellAppearance,
    classList: makeClassList(rootClasses, queueRootClassMutation),
    getAttribute() { return null; },
    style: {
      setProperty(key, value) { rootStyles.set(key, value); },
      removeProperty(key) { rootStyles.delete(key); },
    },
    appendChild(node) {
      node.parentElement = root;
      nodes.set(node.id, node);
    },
  };
  const body = {
    className: "",
    getAttribute() { return null; },
    appendChild(node) {
      node.parentElement = body;
      nodes.set(node.id, node);
    },
  };
  const shellClasses = new Set();
  const shellMain = {
    classList: makeClassList(shellClasses),
    querySelectorAll(selector) {
      return selector === '[role="main"]' && hasMain ? [routeMain] : [];
    },
    getBoundingClientRect() {
      return { left: 290, top: 36, width: 990, height: 784 };
    },
  };
  const routeClasses = new Set();
  const hiddenShellClasses = new Set();
  const hiddenRouteClasses = new Set();
  const hiddenRoute = { classList: makeClassList(hiddenRouteClasses) };
  const hiddenShell = {
    classList: makeClassList(hiddenShellClasses),
    getBoundingClientRect() { return { width: 0, height: 0 }; },
    querySelectorAll(selector) { return selector === '[role="main"]' ? [hiddenRoute] : []; },
  };
  const utilityClasses = new Set();
  const utilityNode = { classList: makeClassList(utilityClasses) };
  const routeMain = {
    classList: makeClassList(routeClasses),
    querySelectorAll(selector) {
      if (selector === '[data-testid="home-icon"]' && homePresent) return [{}];
      if (selector === '[class*="_homeUtilityBar_"]' && utilityPresent) return [utilityNode];
      return [];
    },
  };
  const staleHome = { classList: makeClassList(new Set(["dream-home"])) };
  const staleShell = { classList: makeClassList(new Set(["dream-home-shell"])) };

  const createElement = (tagName) => {
    if (tagName === "canvas" && analysisFixture) {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            drawImage() {},
            getImageData() { return { data: analysisFixture.pixels }; },
          };
        },
      };
    }
    return {
      id: "",
      dataset: {},
      style: {},
      classList: makeClassList(),
      parentElement: null,
      textContent: "",
      innerHTML: "",
      setAttribute() {},
      remove() { nodes.delete(this.id); },
    };
  };
  if (staleSkin) {
    const style = createElement();
    style.id = "codex-dream-skin-style";
    nodes.set(style.id, style);
    const chrome = createElement();
    chrome.id = "codex-dream-skin-chrome";
    nodes.set(chrome.id, chrome);
  }

  const document = {
    documentElement: root,
    head: root,
    body,
    createElement,
    getElementById(id) { return nodes.get(id) ?? null; },
    querySelector(selector) {
      if (selector === "main[data-app-shell-main-surface]") return modernShell && hasMain ? shellMain : null;
      if (selector === "main.main-surface") return !modernShell && hasMain ? shellMain : null;
      if (selector === "main") return hasMain ? shellMain : null;
      if (selector === "aside.app-shell-left-panel") return hasSidebar ? {} : null;
      if (selector === '[role="main"]:has([data-testid="home-icon"])') {
        return hasMain && homePresent ? routeMain : null;
      }
      if (selector === '[role="main"]') return hasMain ? routeMain : null;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'main[data-app-shell-main-surface], main.main-surface') {
        return hasMain ? (hiddenShellBeforeVisible ? [hiddenShell, shellMain] : [shellMain]) : [];
      }
      if (selector === '[role="main"]') {
        return hasMain ? (hiddenShellBeforeVisible ? [hiddenRoute, routeMain] : [routeMain]) : [];
      }
      if (selector === ".dream-task") return routeClasses.has("dream-task") ? [routeMain] : [];
      if (selector === ".dream-shell-main") return shellClasses.has("dream-shell-main") ? [shellMain] : [];
      if (selector === ".dream-home-utility") {
        return utilityClasses.has("dream-home-utility") ? [utilityNode] : [];
      }
      if (!staleSkin) return [];
      if (selector === ".dream-home") return [staleHome];
      if (selector === ".dream-home-shell") return [staleShell];
      return [];
    },
  };
  const context = {
    window: {
      matchMedia() { return { matches: osAppearance === "dark" }; },
    },
    document,
    MutationObserver: class {
      constructor(callback) {
        this.callback = callback;
        this.records = [];
        this.target = null;
        this.options = null;
        observers.push(this);
      }
      observe(target, options = {}) {
        this.target = target;
        this.options = options;
      }
      disconnect() {
        this.target = null;
        this.records = [];
      }
      takeRecords() {
        const records = this.records;
        this.records = [];
        return records;
      }
    },
    URL: {
      createObjectURL() { objectUrlCount += 1; return `blob:fixture-${objectUrlCount}`; },
      revokeObjectURL(value) { revokedUrls.push(value); },
    },
    Blob,
    Uint8Array,
    atob,
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 2,
    clearTimeout: () => {},
    getComputedStyle() { return { colorScheme: computedColorScheme }; },
  };
  if (analysisFixture) {
    context.Image = class {
      naturalWidth = analysisFixture.naturalWidth;
      naturalHeight = analysisFixture.naturalHeight;
      set src(_) { this.onload(); }
    };
  }

  return {
    context,
    nodes,
    observers,
    rootClasses,
    rootStyles,
    revokedUrls,
    shellClasses,
    shellMain,
    routeMain,
    makeClassList,
    hiddenShellClasses,
    routeClasses,
    utilityClasses,
    setShellPresent(value) {
      hasMain = value;
      hasSidebar = value;
    },
    setSidebarPresent(value) { hasSidebar = value; },
    setMainPresent(value) { hasMain = value; },
  };
}

const motionFixture = createFixture({ shellPresent: true });
const motionDocument = motionFixture.context.document;
const listeners = new Map();
const events = {
  addEventListener(name, cb) { listeners.set(name, cb); },
  removeEventListener(name) { listeners.delete(name); },
};
Object.assign(motionDocument, events);
const motionPreference = { ...events, matches: false };
motionFixture.context.window.matchMedia = () => motionPreference;
const makeNode = motionDocument.createElement;
motionDocument.createElement = tag => {
  const node = makeNode(tag);
  if (tag === "video") Object.assign(node, {
    paused: true,
    play() { this.paused = false; this.onplaying(); return Promise.resolve(); },
    pause() { this.paused = true; },
    removeAttribute(key) { delete this[key]; },
    load() {},
  });
  return node;
};
const animated = buildPayload({ appearance: "dark", videoData: "data:video/mp4;base64,AA==" });
vm.runInNewContext(animated, motionFixture.context);
const player = motionFixture.nodes.get("codex-dream-skin-video");
assert.ok(player.loop && player.muted && !player.paused && !player.hidden);
motionDocument.hidden = true;
listeners.get("visibilitychange")();
assert.equal(player.paused, true);
motionDocument.hidden = false;
listeners.get("visibilitychange")();
assert.equal(player.paused, false);
const motionObserver = motionFixture.observers[0];
assert.ok(motionObserver.options.attributeFilter.includes("data-reduced-motion"));
const appMotionChange = () => motionObserver.callback([{ attributeName: "data-reduced-motion" }]);
motionDocument.documentElement.getAttribute = key => key === "data-reduced-motion" ? "true" : null;
appMotionChange();
assert.ok(player.paused && player.hidden);
motionPreference.matches = true;
listeners.get("change")();
motionDocument.documentElement.getAttribute = () => null;
appMotionChange();
assert.ok(player.paused && player.hidden);
motionPreference.matches = false;
listeners.get("change")();
assert.ok(!player.paused && !player.hidden);
vm.runInNewContext(payload, motionFixture.context);
assert.ok(player.paused && !player.src && !motionFixture.nodes.has(player.id));
assert.equal(listeners.size, 0);
assert.equal(motionFixture.revokedUrls.length, 2);
vm.runInNewContext(animated, motionFixture.context);
motionFixture.nodes.get(player.id).onerror();
motionFixture.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.ok(!motionFixture.nodes.has(player.id) && motionFixture.rootStyles.has("--dream-art"));
motionFixture.context.window.__CODEX_DREAM_SKIN_STATE__.cleanup();
assert.equal(listeners.size, 0);

const modernMain = createFixture({ shellPresent: true, modernShell: true, sidebarPresent: false });
const modernResult = vm.runInNewContext(payload, modernMain.context);
assert.equal(modernResult.installed, true);
assert.equal(modernMain.shellClasses.has("dream-shell-main"), true);
assert.equal(modernMain.rootClasses.has("codex-dream-skin"), true);

const hiddenHome = createFixture({ shellPresent: true, modernShell: true, hiddenShellBeforeVisible: true });
vm.runInNewContext(payload, hiddenHome.context);
assert.equal(hiddenHome.shellClasses.has("dream-shell-main"), true,
  "The visible task surface must receive the skin when a hidden home is mounted first.");
assert.equal(hiddenHome.hiddenShellClasses.has("dream-shell-main"), false,
  "The hidden home surface must not receive the skin.");

const main = createFixture({ shellPresent: true });
let resize;
let observed;
main.context.ResizeObserver = class {
  constructor(callback) { resize = callback; }
  observe(element) { observed = element; }
  disconnect() { observed = null; }
};
const timeline = { classList: main.makeClassList() };
const routes = main.shellMain.querySelectorAll;
const cachedHome = {
  checkVisibility: () => false,
  querySelectorAll: () => [{}],
};
main.shellMain.querySelectorAll = selector => {
  if (selector.includes("data-app-action-timeline-scroll")) return [timeline];
  if (selector === '[role="main"]') return [cachedHome, main.routeMain];
  return routes(selector);
};
const mainResult = vm.runInNewContext(payload, main.context);
assert.equal(main.shellClasses.has("dream-home-shell"), false);
assert.equal(observed, timeline);
for (const width of [936, 1319, 1050, 760, 1319]) {
  resize([{ target: timeline, contentRect: { width } }]);
  assert.equal(timeline.classList.contains("dream-wide-timeline"), width === 1319);
}
assert.equal(mainResult.installed, true);
assert.equal(main.rootClasses.has("codex-dream-skin"), true);
assert.equal(main.rootStyles.get("--dream-art"), 'url("blob:fixture-1")');
assert.equal(main.nodes.has("codex-dream-skin-style"), true);
assert.equal(main.nodes.has("codex-dream-skin-chrome"), true);
assert.equal(main.rootClasses.has("dream-theme-dark"), true);
assert.equal(main.rootClasses.has("dream-art-standard"), true);
assert.equal(main.rootClasses.has("dream-task-ambient"), true);
assert.equal(main.shellClasses.has("dream-shell-main"), true);
assert.equal(main.routeClasses.has("dream-task"), true);
assert.equal(main.context.window.__CODEX_DREAM_SKIN_STATE__.cleanup(), true);
assert.equal(observed, null);
assert.equal(timeline.classList.contains("dream-wide-timeline"), false);
assert.equal(main.rootClasses.has("codex-dream-skin"), false);
assert.equal(main.rootClasses.has("dream-theme-dark"), false);
assert.equal(main.nodes.has("codex-dream-skin-style"), false);
assert.equal(main.nodes.has("codex-dream-skin-chrome"), false);
assert.deepEqual(main.revokedUrls, ["blob:fixture-1"]);

const reinjected = createFixture({ shellPresent: true });
vm.runInNewContext(payload, reinjected.context);
const firstState = reinjected.context.window.__CODEX_DREAM_SKIN_STATE__;
vm.runInNewContext(payload, reinjected.context);
const secondState = reinjected.context.window.__CODEX_DREAM_SKIN_STATE__;
assert.notEqual(secondState.installToken, firstState.installToken);
assert.equal(secondState.artUrl, "blob:fixture-2");
assert.equal(reinjected.rootStyles.get("--dream-art"), 'url("blob:fixture-2")');
assert.deepEqual(reinjected.revokedUrls, ["blob:fixture-1"]);
assert.equal(firstState.cleanup(), false);
assert.equal(secondState.cleanup(), true);

const auxiliary = createFixture({ shellPresent: false, staleSkin: true });
const auxiliaryResult = vm.runInNewContext(payload, auxiliary.context);
assert.equal(auxiliaryResult.installed, true);
assert.equal(auxiliary.rootClasses.has("codex-dream-skin"), false);
assert.equal(auxiliary.rootStyles.has("--dream-art"), false);
assert.equal(auxiliary.nodes.has("codex-dream-skin-style"), false);
assert.equal(auxiliary.nodes.has("codex-dream-skin-chrome"), false);

auxiliary.setShellPresent(true);
auxiliary.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(auxiliary.rootClasses.has("codex-dream-skin"), true);
assert.equal(auxiliary.nodes.has("codex-dream-skin-style"), true);
assert.equal(auxiliary.nodes.has("codex-dream-skin-chrome"), true);

// Collapsing the left rail removes aside.app-shell-left-panel while the main
// surface remains. The active theme must stay applied instead of flashing the
// native Codex chrome.
const collapsedSidebar = createFixture({
  shellPresent: true,
  mainPresent: true,
  sidebarPresent: false,
  staleSkin: true,
});
const collapsedResult = vm.runInNewContext(payload, collapsedSidebar.context);
assert.equal(collapsedResult.installed, true);
assert.equal(collapsedSidebar.rootClasses.has("codex-dream-skin"), true);
assert.equal(collapsedSidebar.rootStyles.has("--dream-art"), true);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-style"), true);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-chrome"), true);
assert.equal(collapsedSidebar.rootClasses.has("dream-theme-dark"), true);

collapsedSidebar.setSidebarPresent(false);
collapsedSidebar.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(collapsedSidebar.rootClasses.has("codex-dream-skin"), true);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-style"), true);

collapsedSidebar.setMainPresent(false);
collapsedSidebar.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(collapsedSidebar.rootClasses.has("codex-dream-skin"), false);
assert.equal(collapsedSidebar.nodes.has("codex-dream-skin-style"), false);

const configured = createFixture({
  shellPresent: true,
  homePresent: true,
  utilityPresent: true,
});
const configuredPayload = buildPayload({
  appearance: "light",
  palette: { accent: "#d45a70" },
  art: { focusX: .15, focusY: .8, safeArea: "right", taskMode: "off" },
});
const configuredResult = vm.runInNewContext(configuredPayload, configured.context);
assert.equal(configuredResult.adaptive, true);
assert.equal(configured.rootClasses.has("dream-theme-light"), true);
assert.equal(configured.rootClasses.has("dream-theme-dark"), false);
assert.equal(configured.rootClasses.has("dream-focus-left"), true);
assert.equal(configured.rootClasses.has("dream-safe-right"), true);
assert.equal(configured.rootClasses.has("dream-task-off"), true);
assert.equal(configured.rootStyles.get("--dream-art-position"), "15% 80%");
assert.equal(configured.rootStyles.get("--dream-accent"), "#d45a70");
assert.equal(configured.routeClasses.has("dream-home"), true);
assert.equal(configured.routeClasses.has("dream-task"), false);
assert.equal(configured.utilityClasses.has("dream-home-utility"), true);
assert.equal(configured.context.window.__CODEX_DREAM_SKIN_STATE__.cleanup(), true);
assert.equal(configured.utilityClasses.has("dream-home-utility"), false);

const analysisPixels = new Uint8ClampedArray(48 * 12 * 4);
for (let index = 0; index < 48 * 12; index += 1) {
  const offset = index * 4;
  const x = index % 48;
  const subject = x >= 34 && x <= 42;
  analysisPixels[offset] = subject ? 210 : 246;
  analysisPixels[offset + 1] = subject ? 84 : 239;
  analysisPixels[offset + 2] = subject ? 112 : 237;
  analysisPixels[offset + 3] = 255;
}
const analyzed = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 1200, naturalHeight: 400, pixels: analysisPixels },
});
vm.runInNewContext(payload, analyzed.context);
await Promise.resolve();
assert.equal(analyzed.rootClasses.has("dream-theme-dark"), true);
assert.equal(analyzed.rootClasses.has("dream-theme-light"), false);
assert.equal(analyzed.rootClasses.has("dream-art-wide"), true);
assert.equal(analyzed.rootClasses.has("dream-task-banner"), true);
assert.equal(analyzed.rootClasses.has("dream-safe-left"), true);
assert.notEqual(analyzed.rootStyles.get("--dream-accent"), "rgb(216 104 119)");

const standardArt = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 800, naturalHeight: 800, pixels: analysisPixels },
});
vm.runInNewContext(payload, standardArt.context);
await Promise.resolve();
assert.equal(standardArt.rootClasses.has("dream-art-standard"), true);
assert.equal(standardArt.rootClasses.has("dream-task-ambient"), true);
assert.equal(standardArt.rootClasses.has("dream-task-banner"), false);

for (const accent of ["#FF45D4", "#C78E83", "#303038"]) {
  const fixed = createFixture({ shellPresent: true });
  vm.runInNewContext(buildPayload({ palette: { accent } }), fixed.context);
  assert.equal(fixed.rootStyles.get("--dream-accent-ink"),
    accent === "#303038" ? "rgb(250 248 251)" : "rgb(26 24 28)");
}

const portrait = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 1920, naturalHeight: 1280, pixels: analysisPixels },
});
vm.runInNewContext(buildPayload({
  appearance: "dark",
  art: { immersive: true, shade: .56, homeZoom: .2 },
  palette: { accent: "#AC8491", canvas: "#0E0D11" },
  artMetadata: { ratio: 1.5 },
}), portrait.context);
assert.equal(portrait.rootClasses.has("dream-art-wide"), true);
await Promise.resolve();
assert.equal(portrait.rootClasses.has("dream-art-wide"), true);
assert.equal(portrait.rootClasses.has("dream-art-standard"), false);
assert.equal(portrait.rootStyles.get("--dream-accent-ink"), "rgb(26 24 28)");
const portraitStyle = portrait.nodes.get("codex-dream-skin-style");
assert.match(portraitStyle.textContent, /--dream-canvas: #0E0D11/);
assert.match(portraitStyle.textContent, /max\(100vw, 180vh\)/);
assert.match(portraitStyle.textContent, /--dream-task-immersive-mid: .*?60%/);
vm.runInNewContext(payload, portrait.context);
assert.doesNotMatch(portraitStyle.textContent, /#0E0D11/);
await Promise.resolve();
assert.equal(portrait.rootClasses.has("dream-art-standard"), true);

const mediumWide = createFixture({
  shellPresent: true,
  analysisFixture: { naturalWidth: 2100, naturalHeight: 1000, pixels: analysisPixels },
});
vm.runInNewContext(payload, mediumWide.context);
await Promise.resolve();
assert.equal(mediumWide.rootClasses.has("dream-art-wide"), true);
assert.equal(mediumWide.rootClasses.has("dream-task-ambient"), true);
assert.equal(mediumWide.rootClasses.has("dream-task-banner"), false);

const nativeLight = createFixture({ shellPresent: true, shellAppearance: "light" });
vm.runInNewContext(payload, nativeLight.context);
assert.equal(nativeLight.rootClasses.has("dream-theme-light"), true);
assert.equal(nativeLight.rootClasses.has("dream-theme-dark"), false);

const nativeComputedDark = createFixture({
  shellPresent: true,
  shellAppearance: "",
  computedColorScheme: "dark",
  osAppearance: "light",
});
vm.runInNewContext(payload, nativeComputedDark.context);
assert.equal(nativeComputedDark.rootClasses.has("dream-theme-dark"), true);
assert.equal(nativeComputedDark.rootClasses.has("dream-theme-light"), false);
nativeComputedDark.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(nativeComputedDark.rootClasses.has("dream-theme-dark"), true);
const nativeObserver = nativeComputedDark.observers[0];
nativeObserver.takeRecords();
nativeComputedDark.context.window.__CODEX_DREAM_SKIN_STATE__.ensure();
assert.equal(nativeObserver.takeRecords().length, 0,
  "Sampling the native computed color-scheme must not queue a self-triggering root mutation pass.");

const metadataWide = createFixture({ shellPresent: true });
vm.runInNewContext(buildPayload({ artMetadata: { ratio: 16 / 9 } }), metadataWide.context);
assert.equal(metadataWide.rootClasses.has("dream-art-wide"), true);
assert.equal(metadataWide.rootClasses.has("dream-art-standard"), false);

console.log("PASS: renderer applies adaptive theme metadata, keeps skin without a sidebar, and preserves transparent auxiliary windows.");
