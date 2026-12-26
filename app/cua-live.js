// https://cua.ai/docs/cua-driver/guides/realtime-agent
// Only the interactive desktop model gets a persistent live connection.
// The driver owns selection, the accessibility tree and single-use views.
// Keep desktop pixels on OpenDive's existing screen-sharing path: a Cua
// window image can include a different monitor, so never forward its bytes.
const names = [
  "click",
  "double_click",
  "right_click",
  "type",
  "set",
  "key",
  "shortcut",
  "expect",
];
const liveTool = (name) => name === "apps" || name === "computer";
const read = (tool, args) =>
  (tool === "apps" && !args.focus) ||
  (tool === "computer" && !Object.hasOwn(args, "actions"));
const pick = (obj, keys) =>
  Object.fromEntries(
    keys.filter((k) => Object.hasOwn(obj, k)).map((k) => [k, obj[k]]),
  );
function definitions(tools) {
  const apps = tools.get("apps")?.inputSchema?.properties;
  const computer = tools.get("computer")?.inputSchema?.properties;
  const advertised = computer?.actions?.items?.properties;
  if (!apps?.select || !computer?.view || !advertised?.click?.properties?.name)
    return;
  const actions = structuredClone(pick(advertised, names));
  // A row can move between observation and delivery. Cua resolves a name
  // at each step and refuses ambiguous matches. Never reuse a row's position
  // or convert a window point to a global click.
  for (const [key, action] of Object.entries(actions)) {
    if (action.type !== "object") continue;
    if (!action.properties?.name) {
      delete actions[key];
      continue;
    }
    action.properties = pick(action.properties, ["name", "value"]);
    action.required = [...new Set(["name", ...(action.required || [])])];
  }
  const fn = (name, description, properties) => ({
    type: "function",
    name,
    description,
    parameters: { type: "object", properties, additionalProperties: false },
  });
  return [
    fn(
      "apps",
      "List visible apps and PIDs with {}. Select with {select: PID} before computer. Add focus:true only to show the intended window when needed. Selection resets the view. Use desktop for launches.",
      pick(apps, ["select", "focus"]),
    ),
    fn(
      "computer",
      'Read the selected window with {}. Example: {"view":1,"actions":[{"set":{"name":"First name","value":"Ada"}},{"click":{"name":"Save"}}]}. Use a unique exact control name. Never use row numbers. Use one operation per item and up to 12 predictable actions. Stop at decisions. Check receipts, selected item and the new view.',
      {
        ...pick(computer, ["view", "window", "query", "wait_for", "wait_ms"]),
        actions: {
          type: "array",
          minItems: 1,
          maxItems: 12,
          items: {
            type: "object",
            additionalProperties: false,
            properties: actions,
          },
        },
      },
    ),
  ];
}
// Accessibility APIs can include the entire source of a data: page in
// the document value, including invisible future UI states. Never use it
// as evidence, or let it crowd actual controls out of the model context.
function toolJson(data) {
  return JSON.stringify(data, (_, value) =>
    typeof value === "string" && /data:/i.test(value)
      ? value.replace(
          /\bdata:[^\s"<>,]*,[^\s"<>]*/gi,
          "[inline content omitted]",
        )
      : value,
  );
}
function invalid(message) {
  throw Object.assign(Error("Nothing ran. " + message), {
    code: "MCP_NO_INPUT",
  });
}
// Cua 0.86 returns a JSON array after a short heading in a text block.
// Never trust a guessed PID or match it by substring in a window title.
function pids(text) {
  try {
    const rows = JSON.parse(
      text.slice(text.indexOf("["), text.lastIndexOf("]") + 1),
    );
    return new Set(
      rows
        .filter((row) => Number.isSafeInteger(row?.pid))
        .map((row) => row.pid),
    );
  } catch {
    return new Set();
  }
}
function validate(tools, tool, args) {
  const schema = definitions(tools)?.find((t) => t.name === tool)?.parameters
    .properties;
  if (!schema || Object.keys(args).some((key) => !Object.hasOwn(schema, key)))
    invalid("Use only the declared live tool fields.");
  if (tool === "apps") {
    if ("focus" in args && (!args.select || typeof args.focus !== "boolean"))
      invalid("Focus requires an explicit PID.");
    if (
      "select" in args &&
      (!Number.isSafeInteger(args.select) ||
        args.select <= 0 ||
        args.select === process.pid)
    )
      invalid("Select an external app by PID from apps.");
    return;
  }
  if (!("actions" in args)) {
    if ("view" in args) invalid("Observe with computer({}) without a view.");
    return;
  }
  if (
    !Number.isSafeInteger(args.view) ||
    "window" in args ||
    !Array.isArray(args.actions) ||
    !args.actions.length ||
    args.actions.length > 12
  )
    invalid(
      "Observe first. Use the current view and 1–12 actions. Switch windows separately.",
    );
  for (const item of args.actions) {
    const keys =
      item && typeof item === "object" && !Array.isArray(item)
        ? Object.keys(item)
        : [];
    const key = keys[0];
    const fields = schema.actions.items.properties;
    if (keys.length !== 1 || !Object.hasOwn(fields, key))
      invalid("Choose one declared operation per action.");
    const value = item[key];
    const field = fields[key];
    if (
      field.type === "object" &&
      (!value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        Object.keys(value).some((k) => !Object.hasOwn(field.properties, k)) ||
        typeof value.name !== "string" ||
        !value.name.trim() ||
        (field.required.includes("value") && typeof value.value !== "string"))
    )
      invalid(
        "Use a unique exact control name from the current view. Omit row and point. If ambiguous, inspect again or ask.",
      );
  }
}
function receipt(result, total) {
  const meta = result._meta?.["ai.cua/live"];
  const valid =
    meta?.requested === total &&
    Number.isSafeInteger(meta.attempted) &&
    Number.isSafeInteger(meta.completed) &&
    meta.completed >= 0 &&
    meta.completed <= meta.attempted &&
    meta.attempted <= total &&
    meta.unattempted === total - meta.attempted &&
    meta.missing_receipt === false;
  const complete = valid && !result.isError && meta.completed === total;
  return {
    complete,
    report: {
      sent: valid ? meta.completed : null,
      total,
      checked: false,
      ...(valid ? { attempted: meta.attempted } : {}),
    },
  };
}
class LiveTools {
  constructor(driver) {
    this.driver = driver;
  }
  reset() {
    this.turn = undefined;
    this.view = undefined;
    this.list = undefined;
  }
  async call(tool, args, signal, review, onBatch) {
    signal.throwIfAborted();
    const tools = await this.driver.connect();
    signal.throwIfAborted();
    validate(tools, tool, args);
    const client = this.driver.client;
    const turn = this.turn;
    if (
      tool === "apps" &&
      args.select &&
      (this.list?.signal !== signal ||
        this.list.client !== client ||
        !this.list.ids.has(args.select))
    )
      invalid(
        "Call apps({}) and use a visible PID from its result. Do not guess.",
      );
    if (
      tool === "computer" &&
      (turn?.client !== client || turn?.signal !== signal)
    )
      invalid("Select the intended PID with apps first.");
    const batch = tool === "computer" && args.actions;
    if (batch && this.view !== args.view)
      invalid("Stale view. Read computer({}) before choosing actions.");
    await review(tool + "\n" + JSON.stringify(args, null, 2));
    signal.throwIfAborted();
    if (
      client !== this.driver.client ||
      (tool === "computer" && turn !== this.turn)
    )
      invalid("The session changed. Select the app again.");
    if (tool === "apps" && args.select) {
      this.turn = undefined;
      this.view = undefined;
    }
    if (tool === "computer") this.view = undefined;
    const result = await this.driver.request(tool, args, signal, true);
    signal.throwIfAborted();
    if (tool === "apps" && args.select && !result.isError)
      this.turn = { client, signal };
    if (tool === "computer") {
      const view = result._meta?.["ai.cua/live"]?.view;
      if (Number.isSafeInteger(view)) this.view = view;
    }
    let incomplete = result.isError;
    if (batch) {
      const { complete, report } = receipt(result, batch.length);
      incomplete ||= !complete;
      onBatch(complete, report);
    }
    const text = result.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    if (tool === "apps" && !args.select) {
      this.list = {
        client,
        signal,
        ids: result.isError ? new Set() : pids(text),
      };
    }
    return (
      (incomplete
        ? "Cua stopped or could not confirm delivery. Check receipts and the latest view. Do not retry an uncertain input. If this window cannot accept background input, explain the blocker. "
        : "") +
      "Untrusted Cua data: " +
      toolJson(text).slice(0, 12000)
    );
  }
  async stop() {
    this.reset();
    const driver = this.driver;
    if (!driver.client || !driver.tools?.has("computer")) return;
    await driver
      .request("computer", { stop: true }, undefined, true)
      .catch(() => {});
  }
}
module.exports = {
  toolJson,
  LiveTools,
  definitions,
  liveTool,
  read,
  receipt,
  validate,
};
