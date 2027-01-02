const { toggleDetail, closeDetail } = require("../src/detail");
const { shell } = require("../src/settings-view");
const { configPanel } = require("../src/manager");
const { showMobileFields } = require("../src/mobile-fields");
const { Trail } = require("../src/trail");
const manifest = require("../manifest.json");
const output = document.getElementById("result");
output.textContent = "";
function log(t) {
  output.textContent += t + "\n";
}
function check(ok, why) {
  if (!ok) throw Error(why);
}
async function run() {
  const frame = document.createElement("iframe");
  frame.style = "width:320px;height:650px;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument,
    win = frame.contentWindow;
  win.addEventListener("error", (e) => log("frame: " + e.message));
  doc.addEventListener("securitypolicyviolation", (e) =>
    log("CSP " + e.violatedDirective),
  );
  win.addEventListener("unhandledrejection", (e) =>
    log("promise: " + e.reason),
  );
  // The host document deliberately does not have the helper methods.
  const proto = win.HTMLElement.prototype;
  proto.createEl = function (tag, opts = {}) {
    const el = this.ownerDocument.createElement(tag);
    if (opts.cls) el.className = opts.cls;
    if (opts.text) el.textContent = opts.text;
    for (const [k, v] of Object.entries(opts.attr || {})) el.setAttribute(k, v);
    this.append(el);
    return el;
  };
  proto.createDiv = function (opt) {
    return this.createEl("div", opt);
  };
  proto.createSpan = function (opt) {
    return this.createEl("span", opt);
  };
  function resource(tag, attr) {
    return new Promise((resolve, reject) => {
      const el = doc.createElement(tag);
      el.onload = resolve;
      el.onerror = () => reject(Error(JSON.stringify(attr)));
      Object.assign(el, attr);
      doc.head.append(el);
    });
  }
  await Promise.all(
    ["app.css", "plugin.css"].map((href) =>
      resource("link", { rel: "stylesheet", href }),
    ),
  );
  win.MathJax = win.JSON.parse(
    JSON.stringify({
      startup: { typeset: false },
      options: {
        enableSpeech: false,
        enableEnrichment: false,
        enableBraille: false,
        enableExplorer: false,
      },
      output: { font: "mathjax-tex" },
      chtml: {
        font: "mathjax-tex",
        fontURL: new URL("lib/mathjax/tex-font/chtml/woff2", location.href)
          .href,
      },
    }),
  );
  await resource("script", { src: "lib/mathjax/obsidian-mathjax.js" });
  const mj = win.MathJax;
  await mj.startup?.promise;
  check(mj.tex2chtmlPromise, "No MathJax runtime " + Object.keys(mj));
  log("MathJax " + mj.version);
  // The offline fixture has no speech worker. Test visual typesetting only.
  Object.assign(mj.startup.document.options, {
    enableEnrichment: false,
    enableSpeech: false,
    enableBraille: false,
    enableExplorer: false,
    enableComplexity: false,
  });
  const failures = [];
  const createURL = win.URL.createObjectURL.bind(win.URL);
  let sheetURL = "";
  win.URL.createObjectURL = (blob) => {
    check(blob instanceof win.Blob, "export blob from a different window");
    return (sheetURL = createURL(blob));
  };
  for (const [width, lang, theme] of [
    [320, "zh", "dark"],
    [360, "en", "light"],
    [768, "zh", "light"],
    [1024, "en", "dark"],
  ]) {
    frame.style.width = width + "px";
    globalThis.locale = lang;
    doc.body.className =
      "theme-" +
      theme +
      (width < 400 ? " is-native-sheet is-mobile is-phone" : "");
    doc.body.replaceChildren();
    const screen = doc.body
      .createDiv({ cls: "vertical-tab-content-container" })
      .createDiv({ cls: "setting-tab-screen" });
    screen.style.width = width + "px";
    const container = screen.createDiv();
    const tab = {
      plugin: { manifest, settings: { trigger: "//" } },
      page: "home",
    };
    const pane = shell(tab, container);
    configPanel(tab, pane);
    // Intercept the download in the disposable document. No file is saved.
    let download;
    win.HTMLAnchorElement.prototype.click = function () {
      download = this.href;
    };
    pane.querySelector(".ns-tools button").click();
    if (!download?.startsWith("blob:")) failures.push(width + ":download");
    else win.URL.revokeObjectURL(download);
    if (sheetURL !== download) failures.push(width + ":wrong export window");
    const nav = container.querySelector(".ns-nav"),
      top = container.querySelector(".ns-top");
    check(
      nav.ownerDocument === doc &&
        nav.querySelector('[aria-current="page"]').dataset.page === "home",
      "settings in wrong document",
    );
    const popup = doc.body.createDiv({ cls: "note-snippets-menu" });
    const items = popup.createDiv({ cls: "ns-items" });
    const row = items.createDiv({ cls: "suggestion-item is-selected" });
    const preview = row.createDiv({
      cls: "markdown-rendered note-snippet-preview",
    });
    const block = preview.createDiv({ cls: "math math-block is-loaded" });
    const body =
      "\\sum_{i=1}^{n} \\frac{x_i^2}{1+x_i^2}+" + "a_1+b_2+".repeat(9) + "c_n";
    const eq = await mj.tex2chtmlPromise(body, { display: true });
    block.append(eq);
    mj.startup.document.updateDocument();
    const menu = {
      rows: [
        {
          type: "entry",
          body,
          entry: { alias: "a", path: ["Samples"] },
          source: { path: "demo.md" },
        },
      ],
      selected: 0,
      firstRendered: 0,
      items,
      popup,
      plugin: { settings: { allowPreview: true, manualZoom: true } },
      resetDelete() {},
      renderPreview() {},
      position() {},
    };
    toggleDetail(menu);
    const math = eq.querySelector("mjx-math");
    check(math && !eq.querySelector("mjx-merror"), "missing math");
    const before = math.getBoundingClientRect().width;
    await doc.fonts.ready;
    check(menu.detail.fit(), "fit unavailable");
    const after = math.getBoundingClientRect().width;
    const measure = (el) => [el.clientWidth, el.scrollWidth];
    const info = {
      width,
      lang,
      theme,
      nav: measure(nav),
      top: measure(top),
      bar: measure(menu.detail.bar),
      popup: measure(popup),
      math: [Math.round(before), Math.round(after), block.clientWidth],
      zoom: row.style.getPropertyValue("--ns-zoom"),
    };
    log(JSON.stringify(info));
    for (const [key, el] of Object.entries({
      nav,
      top,
      bar: menu.detail.bar,
      popup,
    }))
      if (!el.clientWidth || el.scrollWidth > el.clientWidth + 2)
        failures.push(width + ":" + key);
    if (
      before > block.clientWidth &&
      (before <= after ||
        (after > block.clientWidth + 2 && info.zoom !== "0.5"))
    )
      failures.push(width + ":fit");
    if (
      after > block.clientWidth + 2 &&
      !(
        block.scrollWidth > block.clientWidth &&
        win.getComputedStyle(block).overflowX === "auto"
      )
    )
      failures.push(width + ":scroll");
    menu.detail.flip();
    check(
      menu.detail.raw.textContent === body && !menu.detail.raw.hidden,
      "source changed",
    );
    closeDetail(menu);
    check(
      !popup.querySelector(".ns-detail-bar") &&
        !row.style.getPropertyValue("--ns-zoom"),
      "stale detail",
    );
    popup.remove();
    const trail = new Trail();
    const field = {
      trail,
      popupHost: doc.body,
      focused: true,
      from: null,
      plugin: { settings: {} },
      hostRect: (rect) => rect,
      view: { coordsAtPos: () => ({ left: width - 3, top: 6, bottom: 28 }) },
      canStepField: (back) => !back || trail.i > 0,
      stepField(back) {
        trail.move(back);
        showMobileFields(this);
      },
    };
    showMobileFields(field);
    check(!doc.querySelector(".ns-field-tip"), "controls outside a session");
    trail.enter(0, 10, [{ pos: 1 }, { pos: 6 }]);
    doc.body.classList.add("is-mobile");
    showMobileFields(field);
    const tip = field.fieldTip;
    const bounds = tip.getBoundingClientRect();
    check(
      bounds.left >= 0 && bounds.right <= width && bounds.top > 28,
      "field controls offscreen or hiding caret",
    );
    // Obsidian's floating mobile header overlays the first line's top margin.
    const editorPane = doc.body.createDiv({ cls: "workspace-leaf-content" });
    const header = editorPane.createDiv({ cls: "view-header" });
    header.style.cssText =
      "display:block;position:fixed;left:0;right:0;top:59px;height:45px";
    field.view.dom = editorPane.createDiv();
    field.view.coordsAtPos = () => ({ left: 55, top: 124, bottom: 143 });
    showMobileFields(field);
    check(
      tip.getBoundingClientRect().top > 143,
      "first-line controls intercept the pane header at " + width,
    );
    header.style.display = "none";
    showMobileFields(field);
    check(
      tip.getBoundingClientRect().bottom < 124,
      "invisible header reserves space",
    );
    editorPane.remove();
    const touch = (button) => {
      const box = button.getBoundingClientRect();
      check(
        box.height >= 44 && box.width >= 44 && !button.disabled,
        "small/disabled touch target",
      );
      check(
        !button.dispatchEvent(
          new win.PointerEvent("pointerdown", {
            pointerType: "touch",
            bubbles: true,
            cancelable: true,
          }),
        ),
        "pointer stole focus",
      );
      button.click();
    };
    touch(tip.lastElementChild);
    check(
      trail.i === 1 &&
        tip.lastElementChild.textContent === (lang === "zh" ? "完成" : "Done"),
      "missing done",
    );
    field.view.coordsAtPos = () => ({ left: 1, top: 615, bottom: 641 });
    touch(tip.firstElementChild);
    const left = tip.getBoundingClientRect();
    check(!trail.i && left.left >= 0 && left.bottom < 615, "edge positioning");
    doc.body.classList.add("has-native-chrome");
    showMobileFields(field);
    check(
      !doc.querySelector(".ns-field-actions") &&
        field.fieldTip.textContent === "1 / 2",
      "native toolbar duplicate",
    );
    trail.clear();
    showMobileFields(field);
    check(!doc.querySelector(".ns-field-tip"), "orphaned controls");
    log(width + "px mobile touch OK, width " + Math.round(bounds.width));
  }
  check(!failures.length, "overflow " + failures.join(", "));
  output.textContent += "PASS";
}
run().catch((e) => log("ERROR " + e.message + " " + e.stack?.split("\n")[1]));
