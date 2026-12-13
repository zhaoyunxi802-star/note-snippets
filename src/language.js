const { getLanguage } = require("obsidian");

function language() {
  const locale =
    getLanguage?.() || document.documentElement.lang || navigator.language;
  return /^zh/i.test(locale) ? "zh" : "en";
}

function t(zh, en) {
  return language() === "zh" ? zh : en;
}

module.exports = { language, t };
