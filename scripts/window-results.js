// The selected window, rather than a model response, records every click.
// Only synthetic fixture labels may appear in the public report.
const assert = require("node:assert/strict");
const { median } = require("./results");
const { scenario } = require("./window-scenarios");

const tasks = Array.from({ length: 10 }, (_, i) => scenario("move", i + 1));
function outcome(row, task) {
  if (!row.inspected) return "unread";
  if (!row.reordered) return "unchanged";
  if (!row.clicks.length) return "noClick";
  if (row.clicks[0] !== task.expected[0]) return "item";
  if (row.clicks.length === 1) return "unfinished";
  if (row.clicks[1] !== task.expected[1]) return "action";
  if (row.clicks.length > 2) return "extra";
  if (!row.matched) return "unconfirmed";
  if (!row.codeRead) return "code";
  if (row.status !== "Reply received") return "review";
  return "passed";
}

function checkRow(row, index) {
  const task = tasks[index];
  for (const field of [
    "inspected",
    "reordered",
    "matched",
    "codeRead",
    "passed",
  ])
    assert.equal(typeof row[field], "boolean");
  assert(Number.isSafeInteger(row.elapsedMs) && row.elapsedMs >= 0);
  assert(Array.isArray(row.clicks));
  assert(
    row.clicks.every((name, n) =>
      (n === 0 ? task.names : task.controls).includes(name),
    ),
    "Unexpected window control",
  );
  if (row.clicks.length) {
    assert(
      Number.isSafeInteger(row.firstMs) &&
        row.firstMs >= 0 &&
        row.firstMs <= row.elapsedMs,
      "Invalid first click",
    );
  } else assert.equal(row.firstMs, null, "No click must have a null time");
  if (row.matched) {
    assert(row.reordered);
    assert.deepEqual(row.clicks, task.expected);
  }
  const reason = outcome(row, task);
  assert.equal(row.passed, reason === "passed", "Inconsistent window result");
  return { ...row, reason };
}

function compare(report) {
  assert.equal(report.platform, "win32-x64");
  assert.equal(report.scenario, "move");
  assert.match(report.driver, /^\d+\.\d+\.\d+$/);
  assert.match(report.revision, /^[a-f0-9]{40}$/);
  assert.match(report.measuredOn, /^\d{4}-\d{2}-\d{2}$/);
  assert(report.runs.length >= 2);
  assert.equal(
    new Set(report.runs.map((r) => r.model)).size,
    report.runs.length,
    "Duplicate model",
  );
  const series = report.runs.map(({ provider, model, rows }) => {
    assert(["gemini", "chatgpt"].includes(provider));
    assert.match(
      model,
      provider === "gemini"
        ? /^gemini-\d+(?:\.\d+)?-live$/
        : /^gpt-\d+(?:\.\d+)?-[a-z]+$/,
    );
    const name = model
      .split("-")
      .map((part) =>
        part === "gpt" ? "GPT" : part[0].toUpperCase() + part.slice(1),
      )
      .join(" ")
      .replace("GPT ", "GPT-");
    assert.equal(rows.length, tasks.length, "Incomplete window run");
    const sorted = rows.toSorted((a, b) => a.id - b.id);
    assert(
      sorted.every((row, i) => row.id === i + 1),
      "Missing or duplicate task",
    );
    const shared = sorted.map(checkRow);
    const clicks = shared.map((r) => r.firstMs).filter(Number.isFinite);
    const passed = shared.filter((r) => r.passed);
    return {
      name,
      model,
      provider,
      shared,
      score: passed.length,
      effects: shared.filter((r) => r.matched && r.inspected).length,
      clickCount: clicks.length,
      first: clicks.length ? median(clicks) : null,
      elapsed: median(shared.map((r) => r.elapsedMs)),
      successTime: passed.length
        ? median(passed.map((r) => r.elapsedMs))
        : null,
    };
  });
  // Early failures can be fast. Break ties by name, never by speed.
  return series.sort(
    (a, b) =>
      b.score - a.score ||
      a.name.localeCompare(b.name, "en", { numeric: true }),
  );
}
module.exports = { tasks, compare };
