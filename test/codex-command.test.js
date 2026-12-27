const test = require("node:test");
const assert = require("node:assert/strict");
const childProcess = require("node:child_process");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function launch(t, root, PATH) {
  const saved = { ...process.env };
  // Keep the real home folders and PATH out of the search.
  Object.assign(process.env, {
    USERPROFILE: root,
    HOME: root,
    APPDATA: path.join(root, "AppData"),
    PATH,
  });
  let call;
  const spawn = childProcess.spawn;
  childProcess.spawn = (program, args) => {
    call = { program, args };
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.kill = () => {};
    return child;
  };
  t.after(() => {
    childProcess.spawn = spawn;
    for (const key of Object.keys(process.env))
      if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const { Server } = require("../app/codex");
  new Server().close();
  return call;
}

function write(file, text = "") {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

test(
  "Codex installed with pnpm on Windows starts through its shim target",
  { skip: process.platform !== "win32" },
  (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "opendive-pnpm-"));
    const bin = path.join(root, "pnpm", "bin");
    const pkg = path.join(
      root,
      "pnpm",
      "global",
      "v11",
      "abc123",
      "node_modules",
      "@openai",
      "codex",
      "bin",
      "codex.js",
    );
    write(pkg);
    write(
      path.join(bin, "codex.cmd"),
      [
        "@SETLOCAL",
        '@IF EXIST "%~dp0\\node.exe" (',
        '  "%~dp0\\node.exe"  "%~dp0\\..\\global\\v11\\abc123\\node_modules\\@openai\\codex\\bin\\codex.js" %*',
        ") ELSE (",
        '  node  "%~dp0\\..\\global\\v11\\abc123\\node_modules\\@openai\\codex\\bin\\codex.js" %*',
        ")",
      ].join("\r\n"),
    );
    const call = launch(t, root, bin);
    assert.equal(call.program, "node.exe");
    assert.equal(call.args[0], pkg);
    assert.equal(call.args[1], "app-server");
  },
);

test(
  "A codex.cmd shim that points outside the Codex package is ignored",
  { skip: process.platform !== "win32" },
  (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "opendive-shim-"));
    const bin = path.join(root, "bin");
    write(path.join(root, "other", "codex.js"));
    write(
      path.join(bin, "codex.cmd"),
      '@node "%~dp0\\..\\other\\codex.js" %*\r\n',
    );
    assert.throws(() => launch(t, root, bin), /Install Codex CLI/);
  },
);
