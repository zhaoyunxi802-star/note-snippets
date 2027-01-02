const { fold } = require("./triggers");
const names = ["custom", "local", "multi"];
function enabled(s, feature) {
  return s.advanced !== false && s.modules?.[feature] !== false;
}
function toggleModule(s, key, on) {
  const modules = Object.fromEntries(
    names.map((k) => [k, k === key ? on : enabled(s, k)]),
  );
  return { ...s, modules, advanced: names.some((k) => modules[k]) };
}
// Keep the basic welcome flag separate from per-feature walkthroughs.
// Older previews used progress.offered as both a boolean and an object.
const guides = {
  custom: "rank",
  local: "local",
  multi: "routes",
  showBind: "slots",
  allowPreview: "reader",
  manualZoom: "zoom",
};
function guideFor(next, key, on) {
  const lesson = guides[key],
    p = next.progress;
  if (
    !lesson ||
    p.guides?.[key] ||
    p.offered?.[key] ||
    p.done.includes(lesson) ||
    p.steps[lesson] != null
  )
    return;
  next.progress = { ...p, guides: { ...p.guides, [key]: true } };
  // An upgraded installation may already have this feature enabled. The
  // first manual switch-off records it without changing imported settings.
  return on ? lesson : undefined;
}
function derived(base) {
  return {
    browseTrigger: base ? base + Array.from(base).at(-1) : "",
    hereTrigger: base ? base + "." : "",
    locationTrigger: base ? base + "@" : "",
  };
}
function changeBase(s, base) {
  const next = { ...s, trigger: base },
    old = derived(s.trigger),
    fresh = derived(base);
  // A blank is a deliberate command-only route. Clearing search alone must
  // never disable the other independently configurable actions.
  if (base && s.trigger)
    for (const key of Object.keys(old))
      if (s[key] === old[key]) next[key] = fresh[key];
  return next;
}
function migrateRoutes(s, saved) {
  const auto = derived(s.trigger);
  // 1.2.x searched tagged notes with the ordinary trigger. Only migrate
  // an actual legacy tag, never the #tp fallback on a fresh install.
  const legacyTagged =
    saved.schema === undefined &&
    saved.advanced === undefined &&
    saved.modules === undefined &&
    saved.quickOnly === undefined &&
    !s.advanced &&
    typeof saved.sourceTag === "string" &&
    !!saved.sourceTag.trim();
  s.quickOnly = saved.quickOnly ?? !legacyTagged;
  s.showBind = saved.showBind === true;
  s.allowPreview = saved.allowPreview === true;
  s.manualZoom = saved.manualZoom === true;
  s.modules = Object.fromEntries(
    names.map((k) => [k, saved.modules?.[k] ?? s.advanced]),
  );
  if (legacyTagged) {
    s.modules.multi = true;
    s.advanced = true;
  }
  s.advanced = s.advanced && names.some((k) => s.modules[k]);
  s.showHints = saved.showHints ?? true;
  s.vaultTrigger = saved.vaultTrigger ?? "";
  // Only old previews supplied a stock all-source trigger. In later builds
  // the same text can be a manual edit, with no onboarding choice recorded.
  const legacyDefault =
    !saved.lastVersion || /^1\.3\.0-(?:alpha|beta)\./.test(saved.lastVersion);
  if (
    legacyDefault &&
    (s.vaultTrigger === "//?" ||
      (s.trigger && s.vaultTrigger === s.trigger + "?")) &&
    saved.progress?.choices?.vaultTrigger !== "applied"
  )
    s.vaultTrigger = "";
  // beta.9 wrote an empty path trigger on upgrade, including on installations
  // which had accepted the former stock trigger during practice.
  const retired =
    saved.lastVersion === "1.3.0-beta.9" && !saved.locationTrigger;
  const existing = [
    s.trigger,
    s.browseTrigger,
    s.localTrigger,
    s.vaultTrigger,
    saved.locationTrigger,
    saved.hereTrigger,
    ...(Array.isArray(s.profiles) ? s.profiles.map((p) => p?.trigger) : []),
  ];
  for (const name of ["locationTrigger", "hereTrigger"]) {
    const key = auto[name];
    const free =
      key &&
      !existing.some(
        (v) =>
          typeof v === "string" &&
          v &&
          fold(v, s.dualTriggers) === fold(key, s.dualTriggers),
      );
    s[name] =
      saved[name] === undefined || (name === "locationTrigger" && retired)
        ? free
          ? key
          : ""
        : saved[name];
  }
}
module.exports = {
  enabled,
  names,
  toggleModule,
  guideFor,
  derived,
  changeBase,
  migrateRoutes,
};
