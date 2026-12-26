const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeWindowSearch,
  matchesWindow,
  filterWindowChoices,
} = require("../app/window-search");

const windows = [
  { label: "Éditeur", value: "win-1" },
  { label: "ÉDITEUR", value: "win-2" },
  { label: "e\u0301diteur", value: "win-3" },
  { label: "東京 - Éditeur", value: "win-4" },
  { label: "ファイル エディタ", value: "win-5" },
  { label: "한글 편집기", value: "win-6" },
];

test("window search ignores case, Latin accents and Unicode spelling", () => {
  assert.equal(normalizeWindowSearch("ÉDITEUR"), "editeur");
  for (const query of ["editeur", "ÉDITEUR", "e\u0301diteur", "  editeur  "]) {
    assert.deepEqual(
      filterWindowChoices(windows, query).map((w) => w.value),
      ["win-1", "win-2", "win-3", "win-4"],
      query,
    );
  }
});

test("window search keeps non-Latin titles searchable", () => {
  assert.deepEqual(
    filterWindowChoices(windows, "東京").map((w) => w.value),
    ["win-4"],
  );
  assert.deepEqual(
    filterWindowChoices(windows, "エディタ").map((w) => w.value),
    ["win-5"],
  );
  assert.deepEqual(
    filterWindowChoices(windows, "한글").map((w) => w.value),
    ["win-6"],
  );
});

test("window search trims whitespace, keeps empty queries and reports no match", () => {
  assert.deepEqual(filterWindowChoices(windows, "   "), windows);
  assert.deepEqual(filterWindowChoices(windows, ""), windows);
  assert.deepEqual(filterWindowChoices(windows, "missing"), []);
  assert.equal(matchesWindow("Éditeur", "  "), true);
  assert.equal(matchesWindow("Éditeur", "missing"), false);
});

test("window search keeps original labels, order and window IDs", () => {
  const duplicates = [
    { label: "Éditeur", value: 11 },
    { label: "Éditeur", value: 22 },
  ];
  const matches = filterWindowChoices(duplicates, "editeur");
  assert.equal(matches.length, 2);
  assert.equal(matches[0], duplicates[0]);
  assert.equal(matches[1], duplicates[1]);
  assert.deepEqual(matches[1], { label: "Éditeur", value: 22 });
  assert.deepEqual(duplicates, [
    { label: "Éditeur", value: 11 },
    { label: "Éditeur", value: 22 },
  ]);
});
