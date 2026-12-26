const test = require("node:test");
const assert = require("node:assert/strict");
const {
  LiveTools,
  definitions,
  receipt,
  validate,
} = require("../app/cua-live");
const { modelTool, readOnlyTool, windowTool } = require("../app/cua-actions");
const { catalog, actions } = require("../app/driver-tools");
const { Recovery, Journal } = require("../app/tasks");
const integer = { type: "integer" };
const click = {
  type: "object",
  properties: {
    name: { type: "string" },
    row: integer,
    point: { type: "array" },
  },
};
const tools = new Map([
  [
    "apps",
    {
      inputSchema: {
        properties: {
          select: integer,
          focus: { type: "boolean" },
          launch: { type: "string" },
        },
      },
    },
  ],
  [
    "computer",
    {
      inputSchema: {
        properties: {
          window: integer,
          view: integer,
          replay: {},
          stop: {},
          actions: {
            items: {
              properties: {
                click,
                script: {},
                drag: {},
                key: { type: "string" },
              },
            },
          },
        },
      },
    },
  ],
  ["browser", { inputSchema: { properties: { steps: {} } } }],
]);
const step = (name, args) => actions(definitions(tools), name, args)[0];
const first = { click: { name: "First" } },
  last = { click: { name: "Next" } };
const batch = { view: 1, actions: [first, last] };
const meta = (overrides = {}) => ({
  "ai.cua/live": {
    view: 1,
    requested: 2,
    attempted: 2,
    completed: 2,
    missing_receipt: false,
    unattempted: 0,
    ...overrides,
  },
});
function fixture() {
  const calls = [];
  const driver = {
    client: {},
    tools,
    connect: async () => tools,
    request: async (name, args, signal, raw) => {
      assert.equal(raw, true);
      calls.push([name, args]);
      return {
        content: [
          {
            type: "text",
            text:
              name === "apps"
                ? 'Apps: [{"pid":42,"title":"PID 12"},{"pid":43}]'
                : "Current control",
          },
          { type: "image", data: "private image" },
        ],
        _meta: meta({ view: args.actions ? 2 : 1 }),
      };
    },
  };
  const live = new LiveTools(driver);
  const controller = new AbortController();
  const call = (name, args, review = () => {}, report = () => {}) =>
    modelTool(
      {},
      step(name, args),
      controller.signal,
      review,
      report,
      true,
      undefined,
      undefined,
      live,
    );
  return { live, driver, calls, call, controller };
}
test("live discovery narrows capabilities without modifying the Cua catalog", async () => {
  const { live } = fixture();
  const host = { available: true, connect: async () => new Map() };
  const list = await catalog(host, false, 1500, false, false, live);
  assert.deepEqual(
    list.map((t) => t.name),
    ["apps", "computer", "desktop"],
  );
  assert.deepEqual(Object.keys(list[0].parameters.properties), [
    "select",
    "focus",
  ]);
  assert.ok(click.properties.point);
  assert.ok(click.properties.row);
  const control = list[1].parameters.properties.actions.items.properties.click;
  assert.deepEqual(Object.keys(control.properties), ["name"]);
  assert.deepEqual(control.required, ["name"]);
  for (const args of [
    { focus: true },
    { launch: "test" },
    { select: 0 },
    { select: process.pid },
  ])
    assert.throws(() => validate(tools, "apps", args), {
      code: "MCP_NO_INPUT",
    });
  for (const args of [
    { stop: true },
    { replay: true },
    { actions: [first] },
    { ...batch, window: 1 },
    { ...batch, actions: [] },
    { ...batch, actions: Array(13).fill(first) },
    { ...batch, actions: [{ click: { point: [1, 2] } }] },
    { ...batch, actions: [{ click: { row: 2 } }] },
    { ...batch, actions: [{ click: { name: " " } }] },
    { ...batch, actions: [{ click: { row: 2, name: "A" } }] },
    { ...batch, actions: [{ script: "bad" }] },
    { ...batch, actions: [{ ...first, key: "enter" }] },
  ])
    assert.throws(() => validate(tools, "computer", args), {
      code: "MCP_NO_INPUT",
    });
  assert.throws(() => validate(tools, "browser", {}), { code: "MCP_NO_INPUT" });
  assert.deepEqual(await catalog(host, false, 1500, true, false, live), []);
  live.driver.connect = async () => new Map([["browser", {}]]);
  assert.deepEqual(
    (await catalog(host, false, 1500, false, false, live)).map((t) => t.name),
    ["desktop"],
  );
});
test("a stale row cannot reach review or consume the view needed for a named action", async () => {
  const { call, calls } = fixture();
  await call("apps", {});
  await call("apps", { select: 42 });
  await call("computer", {});
  await assert.rejects(
    call("computer", { view: 1, actions: [{ click: { row: 6 } }] }, () =>
      assert.fail("row reached review"),
    ),
    { code: "MCP_NO_INPUT" },
  );
  await call("computer", { view: 1, actions: [first] });
  assert.deepEqual(
    calls.filter(([, a]) => a.actions),
    [["computer", { view: 1, actions: [first] }]],
  );
});
test("a live view is scoped to the selection, turn and MCP transport", async () => {
  const { live, driver, calls, call } = fixture();
  assert.equal(windowTool(step("computer", batch)), true);
  assert.equal(readOnlyTool(step("computer", {})), true);
  assert.equal(readOnlyTool(step("computer", batch)), false);
  await assert.rejects(call("computer", {}), { code: "MCP_NO_INPUT" });
  await call("apps", {});
  await assert.rejects(call("apps", { select: 12 }), { code: "MCP_NO_INPUT" });
  await call("apps", { select: 42 });
  const text = await call("computer", {});
  assert.match(text, /Current control/);
  assert.doesNotMatch(text, /private image/);
  await assert.rejects(
    call("computer", batch, () => {
      throw Error("denied");
    }),
    /denied/,
  );
  let report;
  await call("computer", batch, undefined, (ok, value) => {
    assert(ok);
    report = value;
  });
  assert.deepEqual(report, { sent: 2, total: 2, attempted: 2, checked: false });
  await assert.rejects(call("computer", batch), { code: "MCP_NO_INPUT" });
  await call("apps", { select: 43 });
  await assert.rejects(call("computer", { ...batch, view: 2 }), {
    code: "MCP_NO_INPUT",
  });
  await call("computer", {});
  driver.client = {};
  await assert.rejects(call("computer", batch), { code: "MCP_NO_INPUT" });
  await assert.rejects(
    modelTool(
      {},
      step("computer", {}),
      new AbortController().signal,
      () => {},
      undefined,
      false,
      undefined,
      undefined,
      live,
    ),
    /unavailable/,
  );
  await live.stop();
  assert.deepEqual(calls.at(-1), ["computer", { stop: true }]);
  assert.equal(calls.filter(([, a]) => a.actions).length, 1);
});
test("an interrupted live approval cannot send input or revive an old view", async () => {
  const { call, controller, calls } = fixture();
  await call("apps", {});
  await call("apps", { select: 42 });
  await call("computer", {});
  await assert.rejects(
    call("computer", batch, () => controller.abort()),
    { name: "AbortError" },
  );
  assert.equal(calls.length, 3);
});
test("partial receipts protect attempted input across views and leave the unsent suffix pending", () => {
  const recovery = new Recovery();
  const original = step("computer", batch);
  const partial = receipt(
    {
      _meta: meta({ attempted: 1, completed: 1, unattempted: 1 }),
      isError: true,
    },
    2,
  );
  assert.equal(partial.complete, false);
  recovery.partial(original, partial.report);
  assert.throws(
    () => recovery.assertFresh(step("computer", { view: 2, actions: [first] })),
    { code: "ALREADY_SENT" },
  );
  recovery.assertFresh(step("computer", { view: 2, actions: [last] }));
  for (const response of [
    {},
    { _meta: meta({ missing_receipt: true }) },
    { _meta: meta({ completed: 3 }) },
  ]) {
    assert.equal(receipt(response, 2).report.sent, null);
  }
  const journal = new Journal();
  journal.start("gemini");
  const entry = journal.step(original);
  entry.state = "Unconfirmed";
  entry.sequence = partial.report;
  journal.checkpoint(journal.active, 0, [original]);
  assert.deepEqual(journal.active.remaining, ["click"]);
  assert.doesNotMatch(JSON.stringify(journal.active), /row|actions/);
});
