// Compare identical task IDs only. Keep the report pinned to the measured build.
const assert = require("node:assert/strict");
const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { median } = require("./results");
// A release may ship without new measurements. Only advance the chart
// when a newer, complete Windows benchmark has been checked in.
const dir = join(__dirname, "../docs/benchmarks");
const latest = readdirSync(dir)
  .filter((name) => /^desktop-\d+\.\d+\.\d+-win-x64\.json$/.test(name))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  .at(-1);
const file = "benchmarks/" + latest;
const { version, revision, measuredOn, runs: source, selectedWindow } = require(
  join(dir, latest),
);
assert.equal(latest, "desktop-" + version + "-win-x64.json");
assert.match(revision, /^[a-f0-9]{40}$/);
assert.match(measuredOn, /^\d{4}-\d{2}-\d{2}$/);
const date = (fr) =>
  new Date(measuredOn).toLocaleDateString(fr ? "fr-FR" : "en-US", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const names = ["Gemini 4 Live", "GPT-6.3 Astra"];
const models = ["gemini-4-live", "gpt-6.3-astra"];
const tasks = [
  ["Archive a message", "Archiver un message"],
  ["Defer a meeting", "Rejoindre une réunion plus tard"],
  ["Compress a folder", "Compresser un dossier"],
  ["Queue an album", "Ajouter un album à la file"],
  ["Start a ticket", "Démarrer un ticket"],
  ["Add an expense", "Ajouter une dépense"],
  ["Preview a document", "Prévisualiser un document"],
  ["Mute a contact", "Couper les notifications"],
  ["Add photos", "Ajouter des photos"],
  ["Bookmark a tab", "Enregistrer un favori"],
];
function compare(data = source) {
  assert.equal(data.length, models.length);
  return models.map((model, i) => {
    const { rows, summary } = data.find((d) => d.summary.model === model);
    assert.equal(summary.provider, i ? "chatgpt" : "gemini");
    assert.equal(summary.os, "win32");
    assert.equal(summary.arch, "x64");
    assert.equal(summary.total, rows.length);
    const byId = new Map(rows.map((row) => [row.id, row]));
    assert.equal(byId.size, rows.length, "Duplicate task ID");
    const count = (group) =>
      group.filter((row) => row.outcome === "passed").length;
    assert.equal(summary.passed, count(rows));
    for (const row of rows) {
      assert(Number.isFinite(row.elapsedMs) && row.elapsedMs >= 0);
      assert(
        (row.firstMs == null && row.outcome !== "passed") ||
          (Number.isFinite(row.firstMs) &&
            row.firstMs >= 0 &&
            row.elapsedMs >= row.firstMs),
        "Invalid click timing for task " + row.id,
      );
    }
    const shared = tasks.map((_, n) => {
      const row = byId.get(n + 1);
      assert(row, "Missing or invalid timing for task " + (n + 1));
      return row;
    });
    const clicks = shared.map((r) => r.firstMs).filter(Number.isFinite);
    const allClicks = rows.map((r) => r.firstMs).filter(Number.isFinite);
    return {
      name: names[i],
      shared,
      score: count(shared),
      total: rows.length,
      passed: count(rows),
      first: clicks.length ? median(clicks) : null,
      clickCount: clicks.length,
      elapsed: median(shared.map((r) => r.elapsedMs)),
      allFirst: allClicks.length ? median(allClicks) : null,
      allClickCount: allClicks.length,
      allElapsed: median(rows.map((r) => r.elapsedMs)),
    };
  });
}
const seconds = (ms, fr = false) =>
  ms == null
    ? "—"
    : (Math.round(ms / 10) / 100).toFixed(2).replace(".", fr ? "," : ".") +
      " s";
const series = compare();
const [gemini, astra] = series;
assert.equal(gemini.total, 50);
assert.equal(astra.total, tasks.length);
for (const { rows } of source)
  assert.deepEqual(
    rows.map((r) => r.id).sort((a, b) => a - b),
    Array.from({ length: rows.length }, (_, i) => i + 1),
  );
assert.equal(selectedWindow.provider, "chatgpt");
assert.equal(selectedWindow.model, models[1]);
assert.equal(selectedWindow.scenario, "move");
assert.match(selectedWindow.driver, /^\d+\.\d+\.\d+$/);
assert.deepEqual(
  selectedWindow.rows.map((r) => r.id),
  astra.shared.map((r) => r.id),
);
for (const row of selectedWindow.rows) {
  assert.equal(typeof row.passed, "boolean");
  assert(Number.isFinite(row.elapsedMs) && row.elapsedMs >= 0);
  if (row.passed)
    assert(
      row.matched &&
        row.reordered &&
        row.clicks.length === 2 &&
        row.status === "Reply received",
    );
}
const nativePassed = selectedWindow.rows.filter((r) => r.passed).length;
const nativeTime = median(selectedWindow.rows.map((r) => r.elapsedMs));
const ceiling =
  Math.ceil(
    Math.max(1, ...series.flatMap((s) => [s.first, s.elapsed])) / 2000,
  ) * 2000;
const width = (value) => ((100 * value) / ceiling).toFixed(3);
function graphic() {
  const rows = series
    .map(({ name, first, elapsed, score, shared }, i) => {
      const time = (x, v) =>
        '<text x="' +
        x +
        '" y="0" class="number">' +
        seconds(v) +
        '</text><rect x="' +
        x +
        '" y="21" width="216" height="10" rx="5" fill="#58404d"/><rect x="' +
        x +
        '" y="21" width="' +
        ((216 * v) / ceiling).toFixed(2) +
        '" height="10" rx="5" fill="url(#heat)"/>';
      const dots = shared
        .map(
          ({ outcome }, n) =>
            '<rect x="' +
            (847 + n * 18) +
            '" y="18" rx="3" width="12" height="17" ' +
            (outcome === "passed"
              ? 'fill="#ffad6e"'
              : 'fill="none" stroke="#ad8c9a" stroke-width="1.5"') +
            "/>",
        )
        .join("");
      return (
        '<g transform="translate(0 ' +
        (198 + i * 102) +
        ')"><text x="44" y="1" class="model">' +
        name +
        '</text><text x="44" y="29" class="small">' +
        (i ? "ChatGPT" : "Google") +
        "</text>" +
        time(286, first) +
        time(562, elapsed) +
        '<text x="847" y="0" class="number">' +
        score +
        " / " +
        shared.length +
        "</text>" +
        dots +
        "</g>"
      );
    })
    .join("\n");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1070" height="420" viewBox="0 0 1070 420" role="img" aria-labelledby="title desc">\n' +
    '<title id="title">OpenDive performance on ten shared tasks</title><desc id="desc">' +
    series
      .map(
        (s) =>
          s.name +
          " median first click " +
          seconds(s.first) +
          ", total " +
          seconds(s.elapsed) +
          ", " +
          s.score +
          " of 10 correct.",
      )
      .join(" ") +
    "</desc>\n" +
    '<defs><linearGradient id="bg" x2="1" y2=".5"><stop stop-color="#251928"/><stop offset="1" stop-color="#392033"/></linearGradient><linearGradient id="heat"><stop stop-color="#ff6743"/><stop offset="1" stop-color="#ffba72"/></linearGradient><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffbd6b"/><stop offset="1" stop-color="#fe4637"/></linearGradient><clipPath id="disc"><circle cx="69" cy="58" r="25"/></clipPath></defs>\n' +
    "<style>text{font-family:Arial,sans-serif;fill:#fff6e8}.small{font-size:18px;fill:#dbbcc8}.number{font-size:31px;font-weight:700}.model{font-size:25px;font-weight:700}.head{font-size:19px;fill:#ffc490;font-weight:600}</style>\n" +
    '<rect width="1070" height="420" rx="26" fill="url(#bg)"/><path d="M44 106H1026 M44 250H1026 M44 358H1026" stroke="#664052"/><path d="M44 31h50v29H44z M44 64h50v7H44z M44 75h50v5H44z M44 83h50v3H44z" clip-path="url(#disc)" fill="url(#sun)"/>\n' +
    '<text x="111" y="68" class="number">OpenDive</text><text x="1026" y="64" text-anchor="end" class="small">v' +
    version +
    "   ·   " +
    date(false) +
    "   ·   Windows x64   ·   10 shared tasks</text>\n" +
    '<g class="head"><text x="44" y="146" class="head">Model</text><text x="286" y="146" class="head">First click</text><text x="562" y="146" class="head">Total time</text><text x="847" y="146" class="head">Tasks passed</text></g>\n' +
    rows +
    '\n<text x="44" y="395" class="small">Median times include failed runs</text><text x="1026" y="395" text-anchor="end" class="small">Simulated apps   ·   Two clicks and a confirmation code</text></svg>\n'
  );
}
function section(fr = false) {
  const t = (en, local) => (fr ? local : en);
  const first = t("First click", "Premier clic"),
    total = t("Total time", "Durée totale"),
    success = t("Tasks passed", "Tâches réussies");
  const n = tasks.length;
  const modelRows = series
    .map((s) => {
      const ticks = s.shared
        .map(
          (r) =>
            '<i class="' + (r.outcome === "passed" ? "hit" : "miss") + '"></i>',
        )
        .join("");
      const time = (key) =>
        '<span class="perf-time perf-' +
        key +
        '"><strong>' +
        seconds(s[key], fr) +
        '</strong><span class="perf-track" aria-hidden="true"><i style="width:' +
        width(s[key]) +
        '%"></i></span></span>';
      return (
        '<div class="perf-result"><b>' +
        s.name +
        '</b><div class="perf-times">' +
        time("first") +
        time("elapsed") +
        '</div><div class="perf-score"><strong>' +
        s.score +
        "<small> / " +
        n +
        '</small></strong><span aria-hidden="true">' +
        ticks +
        "</span></div></div>"
      );
    })
    .join("\n");
  const outcomes = {
    passed: t("Passed", "Réussi"),
    "wrong-target": t("Wrong target", "Mauvaise cible"),
    "wrong-result": t("Wrong result", "Résultat incorrect"),
    incomplete: t("Incomplete", "Inachevé"),
    timeout: t("Timed out", "Délai dépassé"),
    "provider-error": t("Provider error", "Erreur du fournisseur"),
    "unsupported-action": t("Unsupported action", "Action non prise en charge"),
  };
  const detail = tasks
    .map(
      (names, i) =>
        '<tr><th scope="row">' +
        names[Number(fr)] +
        "</th>" +
        series
          .map(({ shared }) => {
            const r = shared[i];
            return (
              '<td><b class="perf-first">' +
              seconds(r.firstMs, fr) +
              '</b><b class="perf-elapsed">' +
              seconds(r.elapsedMs, fr) +
              '</b><span class="' +
              (r.outcome === "passed" ? "ok" : "failed") +
              '">' +
              (outcomes[r.outcome] || t("Failed", "Échec")) +
              "</span></td>"
            );
          })
          .join("") +
        "</tr>",
    )
    .join("\n");
  const all = gemini;
  return [
    '<section class="wrap performance" id="latency">',
    '<div class="perf-intro"><div><div class="eyebrow">' +
      t("Performance", "Performances") +
      " · OpenDive " +
      version +
      ' · <time datetime="' +
      measuredOn +
      '">' +
      date(fr) +
      "</time>" +
      "</div>",
    "<h2>" +
      t("Speed and <em>accuracy.</em>", "Vitesse et <em>précision.</em>") +
      "</h2></div>",
    "<p>" +
      t(
        "Both models attempted the same ten tasks using screenshots of simulated Windows apps. Each task required two correct clicks and a fresh confirmation code.",
        "Les deux modèles ont reçu dix tâches identiques à réaliser à partir de captures d’applications simulées sous Windows. Pour réussir, il fallait cliquer sur le bon élément, choisir la bonne action et lire un nouveau code de confirmation.",
      ) +
      "</p></div>",
    '<div class="perf-card"><div class="perf-controls"><div class="perf-platform"><img width="30" height="30" src="' +
      (fr ? "../" : "") +
      'sun.svg" alt="">Windows x64</div>',
    '<div class="perf-switch" role="group" aria-label="' +
      t("Median time", "Durée médiane") +
      '"><label><input type="radio" name="timing" value="first" checked><span>' +
      first +
      '</span></label><label><input type="radio" name="timing" value="elapsed"><span>' +
      total +
      "</span></label></div></div>",
    '<div class="perf-labels"><span>' +
      t("Model", "Modèle") +
      "</span><span>" +
      t("Median time", "Durée médiane") +
      "</span><span>" +
      success +
      "</span></div>",
    modelRows,
    '<div class="perf-caption">' +
      t(
        "Times include model startup and failed attempts. Each filled mark is a successful task.",
        "Les temps incluent le démarrage du modèle et les tentatives échouées. Chaque trait plein représente une réussite.",
      ) +
      "</div></div>",
    '<details class="perf-detail"><summary>' +
      t("Results for each task", "Résultats par tâche") +
      '</summary><table><thead><tr><th scope="col"><span class="perf-first">' +
      first +
      '</span><span class="perf-elapsed">' +
      total +
      "</span></th>" +
      series.map((s) => '<th scope="col">' + s.name + "</th>").join("") +
      "</tr></thead><tbody>" +
      detail +
      "</tbody></table></details>",
    '<p class="perf-note">' +
      t(
        "Gemini 4 Live completed <strong>" +
          all.passed +
          " of " +
          all.total +
          "</strong> tasks in the full run, including these ten. The screenshot test excludes voice input, native desktop control and approval time.",
        "Sur la série complète, Gemini 4 Live a réussi <strong>" +
          all.passed +
          " tâches sur " +
          all.total +
          "</strong>, dont ces dix. Le test sur captures exclut la voix, le contrôle natif du bureau et les délais de validation.",
      ) +
      "</p>",
    '<aside class="perf-native"><div><div class="eyebrow">Cua Driver ' +
      selectedWindow.driver +
      " · GPT-6.3 Astra</div><h3>" +
      t("When the list changes order", "Quand la liste change d’ordre") +
      "</h3><p>" +
      t(
        "In a separate Windows test, Cua read the controls of a real window with sample data. The list then changed order. Astra had to find the right item, apply the action and return the new code.",
        "Dans ce test distinct sous Windows, Cua a lu les contrôles d’une vraie fenêtre contenant des données fictives. La liste a ensuite changé d’ordre. Astra devait retrouver le bon élément, appliquer l’action et renvoyer le nouveau code.",
      ) +
      "</p></div><dl><div><dt>" +
      success +
      "</dt><dd>" +
      nativePassed +
      "<small> / " +
      selectedWindow.rows.length +
      "</small></dd></div><div><dt>" +
      t("Median total", "Durée médiane") +
      "</dt><dd>" +
      seconds(nativeTime, fr) +
      "</dd></div></dl></aside>",
    '<div class="perf-links"><a href="benchmarks/">' +
      t("Qwen3-VL 2B vs 4B · 72 attempts", "Qwen3-VL 2B et 4B · 72 essais") +
      ' →</a><a href="https://github.com/elreco/opendive/blob/main/docs/latency.md#isolated-tasks">' +
      t("Method and limitations", "Méthode et limites") +
      ' ↗</a><a href="' +
      (fr ? "../" : "") +
      file +
      '">' +
      t("Raw data", "Données brutes") +
      ' ↗</a><a href="' +
      (fr ? "../" : "") +
      'inside-opendive/">' +
      t("Voice benchmarks", "Mesures vocales") +
      " →</a></div>",
    "</section>",
  ].join("\n");
}
function markdown() {
  const row = ({ name, shared, score, clickCount, first, elapsed }) =>
    `| ${name} | 1–${shared.length} | ${score}/${shared.length} | ${seconds(first)} (${clickCount}) | ${seconds(elapsed)} |`;
  return [
    `[OpenDive ${version}](https://github.com/elreco/opendive/tree/${revision}) · ${date(false)} · Windows x64 · [Per-task results](${file})`,
    "",
    "| Screenshot test | Task IDs | Passed | Median first click (samples) | Median total |",
    "| --- | --- | ---: | ---: | ---: |",
    ...series.map(row),
    `| ${gemini.name} | 1–${gemini.total} | ${gemini.passed}/${gemini.total} | ${seconds(gemini.allFirst)} (${gemini.allClickCount}) | ${seconds(gemini.allElapsed)} |`,
    "",
    `**Separate window test.** GPT-6.3 Astra via ChatGPT and Cua Driver ${selectedWindow.driver} passed **${nativePassed}/${selectedWindow.rows.length}** tasks after a list reorder. Median total time was **${seconds(nativeTime)}**. [How window control differs](#live-selected-window-test-on-windows)`,
  ].join("\n");
}
module.exports = { compare, seconds, graphic, section, markdown, file };
