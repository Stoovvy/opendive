const test = require("node:test");
const assert = require("node:assert/strict");
const data = require("../docs/benchmarks/local-vision.json");

test("Local vision comparison includes failed tasks in every trial", () => {
  assert.deepEqual(
    data.models.map((m) => m.size),
    ["2B", "4B"],
  );
  for (const model of data.models) {
    const totals = [0, 0];
    assert.deepEqual(
      model.runs.map((r) => r[0].labels),
      [true, false, false, true, true, false],
    );
    for (const run of model.runs) {
      assert.deepEqual(
        run.map((r) => r.id),
        [51, 52, 53, 54, 55, 56],
      );
      for (const row of run) {
        assert.equal(row.labels, run[0].labels);
        assert.ok(Number.isFinite(row.elapsedMs) && row.elapsedMs > 0);
        if (row.outcome !== "passed") continue;
        assert.equal(row.completed, row.required);
        assert.equal(row.duplicates, 0);
        assert.equal(row.falseSuccess, false);
        totals[Number(row.labels)]++;
      }
    }
    assert.deepEqual(totals, model.size === "2B" ? [12, 12] : [14, 18]);
  }
});
