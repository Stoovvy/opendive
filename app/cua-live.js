// https://cua.ai/docs/cua-driver/guides/realtime-agent
// Only the interactive desktop model gets a persistent live connection.
// The driver owns selection, the accessibility tree and single-use views.
// The host must authorize the selected window before sharing its image.
const {
  AjvJsonSchemaValidator,
} = require("@modelcontextprotocol/sdk/validation/ajv");
const validators = new WeakMap();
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
function definitions(tools, visual = false) {
  const apps = tools.get("apps")?.inputSchema?.properties;
  const computer = tools.get("computer")?.inputSchema?.properties;
  const advertised = computer?.actions?.items?.properties;
  if (!apps?.select || !computer?.view || !advertised?.click?.properties?.name)
    return;
  const actions = structuredClone(
    pick(
      advertised,
      visual ? [...names, "insert", "drag", "hover", "scroll", "menu"] : names,
    ),
  );
  // A row can move between observation and delivery. Cua resolves a name
  // at each step and refuses ambiguous matches. Never reuse a row's position
  // or convert a window point to a global click.
  for (const [key, action] of Object.entries(actions)) {
    if (action.type !== "object" || key === "scroll") continue;
    if (!action.properties?.name) {
      delete actions[key];
      continue;
    }
    const target = (field) => ({
      ...action,
      properties: pick(action.properties, [field, "value"]),
      required: [...new Set([field, ...(action.required || [])])],
      additionalProperties: false,
    });
    actions[key] =
      visual && key !== "type" && action.properties.point
        ? {
            anyOf: [target("name"), target("point")],
            description: "Use either a name or an [x,y] point. Never both.",
          }
        : target("name");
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
      "List visible apps and PIDs with {}. Select with {select: PID} before computer. For foreground interaction use {select: PID, focus: true}. After every selection read computer({}) to get a new view. Use desktop for launches.",
      pick(apps, ["select", "focus"]),
    ),
    fn(
      "computer",
      "First call apps to list and select a PID. Then call computer with {} and no view. Use only a view returned by computer for input, one operation per item and up to 12 predictable actions. Stop at decisions. Check receipts and the returned view. Prefer unique exact control names. " +
        (visual
          ? 'Use the window image with 0–1000 per axis. Group predictable actions. Example for a visual editor: {"view":1,"actions":[{"click":{"name":"Move"}},{"drag":[200,220,400,320]}]}. Skip tool selection if already active. Type targets named text fields only. For unnamed fields, activate editing before insert or the keys may trigger shortcuts. Example for an object editable by double-click: [{"double_click":{"point":[320,240]}},{"insert":"Title"},{"key":"escape"}]. Check the result before continuing.'
          : 'Example: {"view":1,"actions":[{"set":{"name":"First name","value":"Ada"}},{"click":{"name":"Save"}}]}.'),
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
function validate(tools, tool, args, visual = false) {
  let schemas = validators.get(tools);
  if (!schemas) validators.set(tools, (schemas = new Map()));
  const key = tool + (visual ? "-visual" : "");
  if (!schemas.has(key)) {
    const schema = definitions(tools, visual)?.find(
      (t) => t.name === tool,
    )?.parameters;
    if (!schema) invalid("Use only the declared live tools.");
    schemas.set(key, new AjvJsonSchemaValidator().getValidator(schema));
  }
  const result = schemas.get(key)(args);
  if (!result.valid)
    invalid(
      "Follow the tool schema. Use one name OR one point. Use insert for text at the caret. " +
        result.errorMessage,
    );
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
    if (keys.length !== 1) invalid("Choose one declared operation per action.");
    const value = item[key];
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      key !== "scroll" &&
      (Object.hasOwn(value, "point")
        ? Object.hasOwn(value, "name")
        : !value.name?.trim())
    )
      invalid(
        "Use one exact control name or one point from the current window image.",
      );
  }
}
// Match the desktop model's 0–1000 convention. Cua expects pixels of
// its own JPEG, which can differ from both window bounds and screen DPI.
function pixels(args, { width, height }) {
  const pixel = (n, i) => {
    if (!Number.isSafeInteger(n) || n < 0 || n > 1000)
      invalid("Use coordinates from 0 to 1000 in the latest window image.");
    const size = i % 2 ? height : width;
    return Math.min(size - 1, Math.floor((n * size) / 1000));
  };
  const result = structuredClone(args);
  for (const action of result.actions) {
    if (action.scroll) {
      action.scroll.x = pixel(action.scroll.x, 0);
      action.scroll.y = pixel(action.scroll.y, 1);
    } else if (action.drag) action.drag = action.drag.map(pixel);
    else if (action.hover) action.hover = action.hover.map(pixel);
    else {
      const target = Object.values(action)[0];
      if (target.point) target.point = target.point.map(pixel);
    }
  }
  return result;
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
  constructor(driver, canShare, withInput, measure) {
    this.driver = driver;
    this.canShare = canShare;
    this.withInput = withInput;
    this.measure = measure;
  }
  reset() {
    this.turn = undefined;
    this.view = undefined;
    this.list = undefined;
    this.image = undefined;
  }
  takeFrame(signal) {
    const image = this.image;
    if (!image) return;
    if (
      this.turn?.signal !== signal ||
      signal.aborted ||
      this.turn.client !== this.driver.client ||
      !this.canShare(this.turn.pid, image.window)
    ) {
      this.image = undefined;
      return;
    }
    image.delivered = true;
    return image.frame;
  }
  async call(tool, args, signal, review, onBatch) {
    signal.throwIfAborted();
    const tools = await this.driver.connect();
    signal.throwIfAborted();
    validate(tools, tool, args, !!this.canShare);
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
    const batch = tool === "computer" ? args.actions : undefined;
    if (batch && this.view !== args.view)
      invalid("Stale view. Read computer({}) before choosing actions.");
    const visual = batch?.some(
      (item) =>
        item.click?.point ||
        item.double_click?.point ||
        item.right_click?.point ||
        item.type?.point ||
        item.drag ||
        item.hover ||
        item.scroll ||
        item.insert,
    );
    if (visual && !this.image?.delivered)
      invalid(
        "No matching image. Focus the selected app on the shared display and read computer({}) first.",
      );
    const before = this.image;
    let request = visual ? pixels(args, before) : args;
    // Let Cua observe the first repaint after delivery, within a small
    // bound. Never delay reads or override an explicit wait from the model.
    if (
      batch &&
      this.canShare &&
      args.wait_for == null &&
      args.wait_ms == null &&
      tools
        .get("computer")
        .inputSchema.properties.wait_for?.enum?.includes("change") &&
      tools.get("computer").inputSchema.properties.wait_ms
    )
      request = { ...request, wait_for: "change", wait_ms: 180 };
    await review(tool + "\n" + JSON.stringify(request, null, 2));
    signal.throwIfAborted();
    if (
      client !== this.driver.client ||
      (tool === "computer" && turn !== this.turn) ||
      (batch && this.view !== args.view) ||
      (visual &&
        (!this.image?.delivered || !this.canShare(turn.pid, this.image.window)))
    )
      invalid("The session changed. Select the app again.");
    this.image = undefined;
    if (tool === "apps" && args.select) {
      this.turn = undefined;
      this.view = undefined;
    }
    if (tool === "computer") this.view = undefined;
    const send = () => this.driver.request(tool, request, signal, true);
    const result =
      batch && this.withInput
        ? await this.withInput(batch, send)
        : await send();
    signal.throwIfAborted();
    if (
      client !== this.driver.client ||
      (tool === "computer" && this.turn !== turn)
    )
      invalid("Session ended. Inspect the result before continuing.");
    if (tool === "apps" && args.select && !result.isError)
      this.turn = { client, signal, pid: args.select };
    if (tool === "computer") {
      const { view, window } = result._meta?.["ai.cua/live"] || {};
      if (Number.isSafeInteger(view)) {
        this.view = view;
        const jpeg = result.content.findLast(
          (p) => p.type === "image" && p.mimeType === "image/jpeg",
        );
        if (jpeg?.data && this.canShare?.(turn.pid, window)) {
          const frame = "data:image/jpeg;base64," + jpeg.data;
          const { width, height } = this.measure(frame);
          if (width > 0 && height > 0)
            this.image = { window, frame, width, height };
        }
      }
    }
    let incomplete = result.isError;
    if (batch) {
      const { complete, report } = receipt(result, batch.length);
      incomplete ||= !complete;
      // Only a completed delivery with a changed image on this exact
      // window earns progress. It does not prove that the goal was met.
      const changed =
        complete &&
        !!before?.delivered &&
        before.window === this.image?.window &&
        before.frame !== this.image.frame &&
        batch.some((a) => !("expect" in a));
      onBatch(complete, report, changed);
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
      (tool === "computer" && this.canShare && !this.image
        ? "No window image available. For visual work focus the intended window with apps({select: PID, focus: true}) on the primary display and read computer({}) before acting. "
        : "") +
      (incomplete
        ? "Check Cua receipts and the latest view. Replan unsent actions only. Never repeat an uncertain input. "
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
