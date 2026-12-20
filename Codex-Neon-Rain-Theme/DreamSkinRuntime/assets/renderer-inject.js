((cssText, artDataUrl, rawConfig) => {
  const STATE_KEY = "__CODEX_DREAM_SKIN_STATE__";
  const STYLE_ID = "codex-dream-skin-style";
  const CHROME_ID = "codex-dream-skin-chrome";
  const ROOT_CLASSES = [
    "codex-dream-skin",
    "dream-theme-light",
    "dream-theme-dark",
    "dream-art-wide",
    "dream-art-standard",
    "dream-focus-left",
    "dream-focus-center",
    "dream-focus-right",
    "dream-safe-left",
    "dream-safe-center",
    "dream-safe-right",
    "dream-safe-none",
    "dream-task-ambient",
    "dream-task-banner",
    "dream-task-off",
  ];
  const ROOT_PROPERTIES = [
    "--dream-art",
    "--dream-art-position",
    "--dream-focus-x",
    "--dream-focus-y",
    "--dream-accent",
    "--dream-accent-ink",
    "--dream-image-luma",
  ];
  const HOME_UTILITY_CLASS = "dream-home-utility";
  const SHELL_CLASS = "dream-shell-main";
  const installToken = {};
  let samplingNativeShell = false;
  let observer = null;
  window.__CODEX_DREAM_SKIN_DISABLED__ = false;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number(value)));
  const luminance = (red, green, blue) => {
    const linear = [red, green, blue].map((value) => {
      const channel = value / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  };
  const defaultProfile = {
    appearance: "dark",
    accent: [108, 131, 142],
    focusX: .5,
    focusY: .5,
    aspect: 1.6,
    luma: .32,
    safeArea: "center",
  };

  const normalizeConfig = (value) => {
    const config = value && typeof value === "object" ? value : {};
    const art = config.art && typeof config.art === "object" ? config.art : {};
    const hasNumber = (candidate) =>
      (typeof candidate === "number" || (typeof candidate === "string" && candidate.trim() !== "")) &&
      Number.isFinite(Number(candidate));
    const requestedAccent = typeof config?.palette?.accent === "string"
      ? config.palette.accent.trim()
      : "";
    const safeAccent = /^(?:#[\da-f]{3,8}|(?:rgb|hsl|oklch|oklab)\([^;{}]{1,96}\))$/i.test(requestedAccent)
      ? requestedAccent
      : null;
    const appearance = ["auto", "light", "dark"].includes(config.appearance)
      ? config.appearance
      : "auto";
    const safeArea = ["auto", "left", "right", "center", "none"].includes(art.safeArea)
      ? art.safeArea
      : "auto";
    const taskMode = ["auto", "ambient", "banner", "off"].includes(art.taskMode)
      ? art.taskMode
      : "auto";
    const metadataRatio = Number(config?.artMetadata?.ratio);
    return {
      appearance,
      immersive: art.immersive === true,
      safeArea,
      taskMode,
      focusX: hasNumber(art.focusX) ? clamp(art.focusX) : null,
      focusY: hasNumber(art.focusY) ? clamp(art.focusY) : null,
      accent: safeAccent,
      initialAspect: Number.isFinite(metadataRatio) && metadataRatio > 0 ? metadataRatio : null,
    };
  };

  const previous = window[STATE_KEY];
  if (previous?.observer) previous.observer.disconnect();
  if (previous?.timer) clearInterval(previous.timer);
  if (previous?.scheduler?.timeout) clearTimeout(previous.scheduler.timeout);
  if (previous?.artUrl) URL.revokeObjectURL(previous.artUrl);
  const blobUrl = (artDataUrl) => {
    const comma = artDataUrl.indexOf(",");
    const binary = atob(artDataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const mime = /^data:([^;,]+)/.exec(artDataUrl)?.[1] || "image/png";
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  };
  const artUrl = blobUrl(artDataUrl);
  const videoUrl = rawConfig?.videoData ? blobUrl(rawConfig.videoData) : null;
  if (videoUrl) delete rawConfig.videoData;
  let video = null;
  let videoFailed = false;
  const motion = videoUrl && window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduceMotion = () => motion.matches ||
    document.documentElement.getAttribute("data-reduced-motion") === "true" ||
    document.body?.getAttribute("data-reduced-motion") === "true";
  const detachVideo = () => {
    if (!video) return;
    const el = video;
    video = null;
    el.onplaying = el.onerror = null;
    el.pause();
    el.removeAttribute("src");
    el.load();
    el.remove();
  };
  const syncPlayback = () => {
    if (!video) return;
    const el = video;
    const reduced = reduceMotion();
    if (document.hidden || reduced) {
      el.pause();
      el.hidden = reduced;
    } else if (el.paused) {
      el.play().catch(error => {
        if (video === el && error.name !== "AbortError") el.onerror();
      });
    }
  };
  const ensureVideo = (enabled) => {
    if (!videoUrl || videoFailed) return;
    if (!enabled) return detachVideo();
    if (video?.parentElement === document.body) return;
    detachVideo();
    const el = video = document.createElement("video");
    el.id = "codex-dream-skin-video";
    el.muted = el.loop = el.playsInline = el.disablePictureInPicture = true;
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    el.onplaying = () => { el.hidden = reduceMotion(); };
    el.onerror = () => {
      videoFailed = true;
      detachVideo(); // The JPEG remains on the body if the codec is unavailable.
    };
    el.src = videoUrl;
    document.body.appendChild(el);
    syncPlayback();
  };
  if (videoUrl) {
    document.addEventListener("visibilitychange", syncPlayback);
    motion.addEventListener("change", syncPlayback);
  }
  const disposeVideo = () => {
    if (!videoUrl) return;
    document.removeEventListener("visibilitychange", syncPlayback);
    motion.removeEventListener("change", syncPlayback);
    detachVideo();
    URL.revokeObjectURL(videoUrl);
  };
  const config = normalizeConfig(rawConfig);
  // Keep overrides on the replaceable stylesheet so switching themes clears them.
  if (config.immersive) {
    const properties = {
      canvas: "canvas", sidebar: "canvas", surface: "surface", "surface-raised": "raised",
      text: "text", "text-muted": "muted",
    };
    const overrides = [];
    for (const [property, key] of Object.entries(properties)) {
      const color = rawConfig.palette?.[key];
      if (/^#[\da-f]{6}$/i.test(color)) overrides.push(`--dream-${property}: ${color}`);
    }
    const shade = clamp(rawConfig.art.shade ?? .5);
    for (const [prefix, opacity] of [["", shade * .6], ["task-", shade]]) {
      for (const [part, extra] of [["sidebar", .18], ["edge", .08], ["mid", .04], ["far", 0]]) {
        const percent = Math.round(clamp(opacity + extra) * 100);
        overrides.push(`--dream-${prefix}immersive-${part}: color-mix(in oklab, var(--dream-canvas) ${percent}%, transparent)`);
      }
    }
    overrides.push("--dream-immersive-composer: color-mix(in oklab, var(--dream-surface-raised) 72%, transparent)");
    cssText += `\n:root.codex-dream-skin:is(.dream-theme-dark, .dream-theme-light) { ${overrides.join(";")} }`;
    // Lift the subject above the home composer without moving the native controls.
    if (rawConfig.art.homeZoom > 0 && config.initialAspect) {
      const width = Math.round(100 * config.initialAspect * (1 + clamp(rawConfig.art.homeZoom)));
      cssText += `\nhtml.codex-dream-skin.dream-art-wide:has(main.dream-shell-main.dream-home-shell) body {
        background-size: max(100vw, ${width}vh) auto !important;
        background-position: ${Math.round((config.focusX ?? .5) * 100)}% bottom !important;
      }`;
    }
  }
  let profile = {
    ...defaultProfile,
    aspect: config.initialAspect ?? defaultProfile.aspect,
  };
  const existingStyle = document.getElementById(STYLE_ID);
  if (existingStyle) {
    existingStyle.textContent = cssText;
    existingStyle.dataset.dreamVersion = "3";
  }

  const analyzeArt = () => new Promise((resolve) => {
    if (typeof Image !== "function") {
      resolve(defaultProfile);
      return;
    }
    const image = new Image();
    image.onload = () => {
      try {
        const width = 48;
        const height = Math.max(12, Math.round(width * image.naturalHeight / image.naturalWidth));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext?.("2d", { willReadFrequently: true });
        if (!context) throw new Error("Canvas is unavailable");
        context.drawImage(image, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height).data;
        let count = 0;
        let totalRed = 0;
        let totalGreen = 0;
        let totalBlue = 0;
        let totalBrightness = 0;
        const samples = [];
        const sampleMap = new Array(width * height);
        for (let offset = 0; offset < pixels.length; offset += 4) {
          if (pixels[offset + 3] < 96) continue;
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          const light = (.2126 * red + .7152 * green + .0722 * blue) / 255;
          const sample = { red, green, blue, light, index: offset / 4 };
          samples.push(sample);
          sampleMap[sample.index] = sample;
          totalRed += red;
          totalGreen += green;
          totalBlue += blue;
          totalBrightness += light;
          count += 1;
        }
        if (!count) throw new Error("Image contains no opaque pixels");
        const average = [totalRed / count, totalGreen / count, totalBlue / count];
        const averageBrightness = totalBrightness / count;
        const information = (start, end) => {
          let total = 0;
          let totalSquared = 0;
          let edges = 0;
          let edgeCount = 0;
          let sampleCount = 0;
          for (let y = 0; y < height; y += 1) {
            for (let x = start; x < end; x += 1) {
              const sample = sampleMap[y * width + x];
              if (!sample) continue;
              total += sample.light;
              totalSquared += sample.light * sample.light;
              sampleCount += 1;
              const previousSample = x > start ? sampleMap[y * width + x - 1] : null;
              const above = y > 0 ? sampleMap[(y - 1) * width + x] : null;
              if (previousSample) { edges += Math.abs(sample.light - previousSample.light); edgeCount += 1; }
              if (above) { edges += Math.abs(sample.light - above.light); edgeCount += 1; }
            }
          }
          const mean = sampleCount ? total / sampleCount : 0;
          const variance = sampleCount ? Math.max(0, totalSquared / sampleCount - mean * mean) : 1;
          return Math.sqrt(variance) * .58 + (edgeCount ? edges / edgeCount : 1) * .42;
        };
        const zoneWidth = Math.max(1, Math.floor(width * .38));
        const leftInformation = information(0, zoneWidth);
        const rightInformation = information(width - zoneWidth, width);
        let safeArea = "center";
        if (leftInformation < rightInformation * .86) safeArea = "left";
        else if (rightInformation < leftInformation * .86) safeArea = "right";
        let focusWeight = 0;
        let focusX = 0;
        let focusY = 0;
        let accentWeight = 0;
        let accent = [0, 0, 0];
        for (const sample of samples) {
          const x = sample.index % width;
          const y = Math.floor(sample.index / width);
          const difference = Math.sqrt(
            (sample.red - average[0]) ** 2 +
            (sample.green - average[1]) ** 2 +
            (sample.blue - average[2]) ** 2,
          ) / 441.7;
          const saliency = .03 + difference ** 1.35;
          focusX += (x / Math.max(1, width - 1)) * saliency;
          focusY += (y / Math.max(1, height - 1)) * saliency;
          focusWeight += saliency;
          const max = Math.max(sample.red, sample.green, sample.blue);
          const min = Math.min(sample.red, sample.green, sample.blue);
          const saturation = max ? (max - min) / max : 0;
          const usableLight = 1 - Math.min(1, Math.abs(sample.light - .46) / .54);
          const weight = saturation ** 2 * (.15 + usableLight);
          accent[0] += sample.red * weight;
          accent[1] += sample.green * weight;
          accent[2] += sample.blue * weight;
          accentWeight += weight;
        }
        const resolvedAccent = accentWeight > 1
          ? accent.map((channel) => Math.round(channel / accentWeight))
          : average.map((channel) => Math.round(channel));
        let resolvedFocusX = clamp(focusX / focusWeight);
        if (safeArea === "left") resolvedFocusX = Math.max(.64, resolvedFocusX);
        if (safeArea === "right") resolvedFocusX = Math.min(.36, resolvedFocusX);
        resolve({
          appearance: averageBrightness >= .58 ? "light" : "dark",
          accent: resolvedAccent,
          focusX: resolvedFocusX,
          focusY: clamp(focusY / focusWeight),
          aspect: image.naturalWidth / Math.max(1, image.naturalHeight),
          luma: clamp(averageBrightness),
          safeArea,
        });
      } catch {
        resolve(defaultProfile);
      }
    };
    image.onerror = () => resolve(defaultProfile);
    image.src = artUrl;
  });

  const detectShellAppearance = () => {
    const root = document.documentElement;
    const body = document.body;
    const classes = `${root?.className || ""} ${body?.className || ""}`
      .toLowerCase()
      .replace(/\bdream-theme-(?:dark|light)\b/g, "");
    if (/\b(dark|electron-dark|theme-dark|appearance-dark)\b/.test(classes)) return "dark";
    if (/\b(light|electron-light|theme-light|appearance-light)\b/.test(classes)) return "light";

    const dataTheme = (
      root?.getAttribute?.("data-theme") ||
      root?.getAttribute?.("data-appearance") ||
      root?.getAttribute?.("data-color-mode") ||
      body?.getAttribute?.("data-theme") ||
      body?.getAttribute?.("data-appearance") ||
      ""
    ).toLowerCase();
    if (dataTheme.includes("dark")) return "dark";
    if (dataTheme.includes("light")) return "light";

    try {
      const hadSkin = root?.classList?.contains?.("codex-dream-skin");
      const savedSkinClasses = hadSkin
        ? ROOT_CLASSES.filter((className) => root.classList.contains(className))
        : [];
      samplingNativeShell = true;
      if (hadSkin) root.classList.remove(...ROOT_CLASSES);
      try {
        const colorScheme = getComputedStyle(root).colorScheme || "";
        if (colorScheme.includes("dark") && !colorScheme.includes("light")) return "dark";
        if (colorScheme.includes("light") && !colorScheme.includes("dark")) return "light";
      } finally {
        if (hadSkin) root.classList.add(...savedSkinClasses);
        observer?.takeRecords?.();
        samplingNativeShell = false;
      }
    } catch {
      samplingNativeShell = false;
    }
    try {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {}
    return "light";
  };

  // Watch the scrollport, since either side panel can shrink it independently
  // of the window. Allow a 736px message column and 232px per header control group.
  let timeline = null;
  const timelineObserver = typeof ResizeObserver === "function" && new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (target === timeline) target.classList.toggle("dream-wide-timeline", contentRect.width >= 1200);
    }
  });
  const watchTimeline = (next) => {
    if (timeline === next) return;
    if (timelineObserver) timelineObserver.disconnect();
    timeline?.classList.remove("dream-wide-timeline");
    timeline = next;
    if (timeline && timelineObserver) timelineObserver.observe(timeline);
  };
  const isPainted = node => node.checkVisibility?.({ visibilityProperty: true }) ?? true;
  const visibleRoute = node => !node.closest?.('[hidden], [inert], [aria-hidden="true"]') && isPainted(node);

  const clearSkinDom = () => {
    watchTimeline(null);
    detachVideo();
    const root = document.documentElement;
    root?.classList.remove(...ROOT_CLASSES);
    for (const property of ROOT_PROPERTIES) root?.style.removeProperty(property);
    document.querySelectorAll(".dream-home").forEach((node) => node.classList.remove("dream-home"));
    document.querySelectorAll(".dream-task").forEach((node) => node.classList.remove("dream-task"));
    document.querySelectorAll(".dream-home-shell").forEach((node) => node.classList.remove("dream-home-shell"));
    document.querySelectorAll(`.${SHELL_CLASS}`).forEach((node) => node.classList.remove(SHELL_CLASS));
    document.querySelectorAll(`.${HOME_UTILITY_CLASS}`).forEach((node) => node.classList.remove(HOME_UTILITY_CLASS));
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(CHROME_ID)?.remove();
  };

  const applyProfile = (root) => {
    const focusX = config.focusX ?? profile.focusX;
    const focusY = config.focusY ?? profile.focusY;
    const appearance = config.appearance === "auto" ? detectShellAppearance() : config.appearance;
    const focus = focusX < .4 ? "left" : focusX > .6 ? "right" : "center";
    const safeArea = config.safeArea === "auto" ? (profile.safeArea ||
      (focus === "left" ? "right" : focus === "right" ? "left" : "center")) : config.safeArea;
    const taskMode = config.taskMode === "auto"
      ? profile.aspect >= 2.25 ? "banner" : "ambient"
      : config.taskMode;
    const accent = config.accent || `rgb(${profile.accent.join(" ")})`;
    const buttonRGB = /^#[\da-f]{6}$/i.test(accent)
      ? accent.slice(1).match(/../g).map(hex => parseInt(hex, 16))
      : profile.accent;
    const button = luminance(...buttonRGB) + .05;
    const darkInk = button / (luminance(26, 24, 28) + .05) > (luminance(250, 248, 251) + .05) / button;
    const accentInk = darkInk ? "rgb(26 24 28)" : "rgb(250 248 251)";
    root.classList.toggle("dream-theme-light", appearance === "light");
    root.classList.toggle("dream-theme-dark", appearance === "dark");
    const immersive = config.immersive || profile.aspect >= 1.75;
    root.classList.toggle("dream-art-wide", immersive);
    root.classList.toggle("dream-art-standard", !immersive);
    for (const value of ["left", "center", "right"]) {
      root.classList.toggle(`dream-focus-${value}`, focus === value);
    }
    for (const value of ["left", "center", "right", "none"]) {
      root.classList.toggle(`dream-safe-${value}`, safeArea === value);
    }
    for (const value of ["ambient", "banner", "off"]) {
      root.classList.toggle(`dream-task-${value}`, taskMode === value);
    }
    root.style.setProperty("--dream-art", `url("${artUrl}")`);
    root.style.setProperty("--dream-art-position", `${Math.round(focusX * 100)}% ${Math.round(focusY * 100)}%`);
    root.style.setProperty("--dream-focus-x", String(focusX));
    root.style.setProperty("--dream-focus-y", String(focusY));
    root.style.setProperty("--dream-accent", accent);
    root.style.setProperty("--dream-accent-ink", accentInk);
    root.style.setProperty("--dream-image-luma", profile.luma.toFixed(3));
  };

  const ensure = () => {
    if (window.__CODEX_DREAM_SKIN_DISABLED__) return;
    const root = document.documentElement;
    if (!root || !document.body) return;

    // Main Codex shell is the content surface. The left rail is optional: Codex
    // removes or rebuilds aside.app-shell-left-panel while collapsing/expanding
    // it, and clearing the skin there flashes native colors over the active theme.
    // True auxiliary windows (pets, blank targets) still have no main surface, so
    // they continue to clear residual skin state.
    const shellMain = [...document.querySelectorAll(
      'main[data-app-shell-main-surface], main.main-surface'
    )].find((candidate) => {
      const bounds = candidate.getBoundingClientRect();
      // Opening a dialog can make the whole painted shell inert.
      return bounds.width > 0 && bounds.height > 0 && isPainted(candidate);
    });
    if (!shellMain) {
      clearSkinDom();
      return;
    }

    for (const candidate of document.querySelectorAll(`.${SHELL_CLASS}`)) {
      if (candidate !== shellMain) candidate.classList.remove(SHELL_CLASS, "dream-home-shell", "dream-task");
    }
    shellMain.classList.add(SHELL_CLASS);

    root.classList.add("codex-dream-skin");
    applyProfile(root);

    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    if (style.dataset.dreamVersion !== "3") {
      style.textContent = cssText;
      style.dataset.dreamVersion = "3";
    }

    const activeCandidates = [...shellMain.querySelectorAll('[role="main"]')].filter(visibleRoute);
    // Decorative home icons can themselves be aria-hidden while visible.
    const home = activeCandidates.find(candidate =>
      [...candidate.querySelectorAll('[data-testid="home-icon"]')].some(isPainted));
    const timelines = shellMain.querySelectorAll('.thread-scroll-container[data-app-action-timeline-scroll]');
    watchTimeline([...timelines].find(visibleRoute) ?? null);
    for (const candidate of document.querySelectorAll('[role="main"]')) {
      candidate.classList.toggle("dream-home", candidate === home);
      candidate.classList.toggle("dream-task", activeCandidates.includes(candidate) && candidate !== home);
    }
    shellMain.classList.toggle("dream-task", !activeCandidates.length);
    const utilityBars = new Set(home ? home.querySelectorAll('[class*="_homeUtilityBar_"]') : []);
    for (const candidate of document.querySelectorAll(`.${HOME_UTILITY_CLASS}`)) {
      if (!utilityBars.has(candidate)) candidate.classList.remove(HOME_UTILITY_CLASS);
    }
    for (const candidate of utilityBars) candidate.classList.add(HOME_UTILITY_CLASS);
    shellMain.classList.toggle("dream-home-shell", Boolean(home));
    ensureVideo(Boolean(home) || config.taskMode !== "off");

    let chrome = document.getElementById(CHROME_ID);
    if (!chrome || chrome.parentElement !== document.body) {
      chrome?.remove();
      chrome = document.createElement("div");
      chrome.id = CHROME_ID;
      chrome.setAttribute("aria-hidden", "true");
      document.body.appendChild(chrome);
    }
    chrome.classList.toggle("dream-home-shell", Boolean(home));
  };

  const cleanup = () => {
    const state = window[STATE_KEY];
    if (state?.installToken !== installToken) return false;
    window.__CODEX_DREAM_SKIN_DISABLED__ = true;
    clearSkinDom();
    state?.observer?.disconnect();
    if (state?.timer) clearInterval(state.timer);
    if (state?.scheduler?.timeout) clearTimeout(state.scheduler.timeout);
    if (state?.artUrl) URL.revokeObjectURL(state.artUrl);
    delete window[STATE_KEY];
    return true;
  };

  const scheduler = { timeout: null };
  const scheduleEnsure = () => {
    if (scheduler.timeout) clearTimeout(scheduler.timeout);
    scheduler.timeout = setTimeout(() => {
      scheduler.timeout = null;
      ensure();
    }, 180);
  };
  observer = new MutationObserver(records => {
    if (samplingNativeShell) return;
    if (video && records.some(record => record.attributeName === "data-reduced-motion")) syncPlayback();
    scheduleEnsure();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "data-theme", "data-appearance", "data-color-mode",
      "data-reduced-motion", "hidden", "aria-hidden", "inert"],
  });
  const timer = setInterval(ensure, 5000);
  // Even older, static-only launchers disconnect the previous observer on switch.
  const lifecycle = {
    disconnect() {
      observer.disconnect();
      watchTimeline(null);
      disposeVideo();
    },
  };
  window[STATE_KEY] = {
    ensure, cleanup, observer: lifecycle, timer, scheduler, artUrl, profile, config, installToken, version: "1.2.0",
  };
  ensure();
  analyzeArt().then((result) => {
    const state = window[STATE_KEY];
    if (state?.installToken !== installToken || window.__CODEX_DREAM_SKIN_DISABLED__) return;
    profile = result;
    state.profile = result;
    ensure();
  });
  return { installed: true, version: "1.2.0", adaptive: true };
})(__DREAM_CSS_JSON__, __DREAM_ART_JSON__, __DREAM_THEME_JSON__)
