const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { parse } = require("parse5");

function loadLab(file, initialUrl, lang) {
  const html = fs.readFileSync(path.join(__dirname, "../docs", file), "utf8");
  const doc = parse(html);
  const elements = new Map();
  const cards = [];
  function collect(node, parentHidden = false) {
    const attrs = Object.fromEntries(
      (node.attrs || []).map((attr) => [attr.name, attr.value]),
    );
    const hidden = parentHidden || "hidden" in attrs;
    const hasClass = (name) => (attrs.class || "").split(/\s+/).includes(name);
    if (attrs.id) elements.set(attrs.id, { value: "" });
    if (hasClass("lab-controls")) elements.set("filters", { hidden });
    if (hasClass("lab-score"))
      cards.push({
        hidden,
        dataset: {
          size: attrs["data-size"],
          input: attrs["data-input"],
          passed: attrs["data-passed"],
          attempts: attrs["data-attempts"],
        },
      });
    for (const child of node.childNodes || []) collect(child, hidden);
  }
  collect(doc);
  const filters = elements.get("filters");
  let change;
  filters.addEventListener = (name, fn) => {
    if (name === "change") change = fn;
  };
  const history = {
    calls: [],
    replaceState(state, title, url) {
      this.calls.push({ state, title, url });
      window.location.href = url;
    },
  };
  const window = {
    location: { href: initialUrl },
    history,
    addEventListener() {},
  };
  const document = {
    documentElement: { lang },
    querySelector(selector) {
      return selector === ".lab-controls" ? filters : null;
    },
    querySelectorAll(selector) {
      return selector === ".lab-score" ? cards : [];
    },
    getElementById(id) {
      return elements.get(id);
    },
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../docs/lab.js"), "utf8"),
    {
      URL,
      document,
      window,
    },
  );
  return {
    cards,
    filters,
    history,
    size: elements.get("lab-size"),
    input: elements.get("lab-input"),
    total: elements.get("lab-total"),
    window,
    change() {
      change();
    },
  };
}

for (const [file, lang, label] of [
  ["benchmarks/index.html", "en", "attempts passed"],
  ["fr/benchmarks/index.html", "fr", "essais réussis"],
]) {
  test(`benchmark links initialize, filter and sync URL on ${file}`, () => {
    const base =
      lang === "fr"
        ? "https://elreco.github.io/opendive/fr/benchmarks/"
        : "https://elreco.github.io/opendive/benchmarks/";
    const lab = loadLab(
      file,
      base + "?foo=bar&size=4B&hints=off#results",
      lang,
    );
    assert.equal(lab.filters.hidden, false);
    assert.equal(lab.size.value, "4B");
    assert.equal(lab.input.value, "false");
    assert.equal(lab.total.value, `14 / 18 ${label}`);
    assert.deepEqual(
      lab.cards.map((card) => card.hidden),
      [true, true, true, false],
    );

    lab.size.value = "";
    lab.input.value = "";
    lab.change();
    assert.equal(lab.total.value, `56 / 72 ${label}`);
    assert.deepEqual(
      lab.cards.map((card) => card.hidden),
      [false, false, false, false],
    );
    assert.equal(lab.window.location.href, base + "?foo=bar#results");
    assert.equal(lab.history.calls.length, 1);

    lab.size.value = "2B";
    lab.input.value = "true";
    lab.change();
    assert.equal(lab.total.value, `12 / 18 ${label}`);
    assert.equal(
      lab.window.location.href,
      base + "?foo=bar&size=2B&hints=on#results",
    );
  });
}

test("benchmark links ignore unknown parameters and keep readable HTML", () => {
  for (const file of ["benchmarks/index.html", "fr/benchmarks/index.html"]) {
    const html = fs.readFileSync(path.join(__dirname, "../docs", file), "utf8");
    assert.match(html, /class="lab-controls" hidden/);
    assert.equal((html.match(/class="lab-score"/g) || []).length, 4);
    assert.doesNotMatch(html, /class="lab-score"[^>]* hidden/);
  }
  const lab = loadLab(
    "benchmarks/index.html",
    "https://elreco.github.io/opendive/benchmarks/?foo=bar&size=8B&hints=maybe#top",
    "en",
  );
  assert.equal(lab.size.value, "");
  assert.equal(lab.input.value, "");
  assert.equal(lab.total.value, "56 / 72 attempts passed");
  lab.size.value = "4B";
  lab.change();
  assert.equal(
    lab.window.location.href,
    "https://elreco.github.io/opendive/benchmarks/?foo=bar&size=4B#top",
  );
});
