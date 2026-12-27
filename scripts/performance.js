// The site, README graphic and latency table share the same audited native run.
const assert = require("node:assert/strict");
const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const { compare, tasks } = require("./window-results");

const dir = join(__dirname, "../docs/benchmarks");
const latest = readdirSync(dir)
  .filter((name) => /^native-\d+\.\d+\.\d+-win-x64\.json$/.test(name))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
  .at(-1);
assert(latest, "Missing Windows Cua benchmark");
const file = "benchmarks/" + latest;
const report = require(join(dir, latest));
const { version, revision, measuredOn, driver } = report;
assert.equal(latest, "native-" + version + "-win-x64.json");
const series = compare(report);
const date = (fr) =>
  new Date(measuredOn).toLocaleDateString(fr ? "fr-FR" : "en-US", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const seconds = (ms, fr = false) =>
  ms == null
    ? "—"
    : (Math.round(ms / 10) / 100).toFixed(2).replace(".", fr ? "," : ".") +
      " s";
const ceiling =
  Math.ceil(
    Math.max(1, ...series.flatMap((s) => [s.first, s.elapsed])) / 5000,
  ) * 5000;
const width = (ms, scale = 100) => ((scale * ms) / ceiling).toFixed(2);
const count = tasks.length;
const method =
  "https://github.com/elreco/opendive/blob/main/docs/latency.md#live-selected-window-test-on-windows";
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function graphic() {
  const height = 218 + series.length * 61;
  const bar = (x, v) =>
    `<text x="${x}" y="7" class="num">${seconds(v)}</text>` +
    (v == null
      ? ""
      : `<rect x="${x + 112}" y="-8" width="104" height="10" rx="5" fill="#58404d"/><rect x="${x + 112}" y="-8" width="${width(v, 104)}" height="10" rx="5" fill="url(#heat)"/>`);
  const rows = series
    .map(({ name, first, elapsed, score, shared, clickCount }, i) => {
      const marks = shared
        .map(
          ({ passed }, n) =>
            `<rect x="${872 + n * 16}" y="-13" width="10" height="21" rx="3" ${passed ? 'fill="url(#sun)"' : 'fill="none" stroke="#997a8b" stroke-width="1.5"'}/>`,
        )
        .join("");
      return `<g transform="translate(0 ${172 + i * 61})"><path d="M40 -32H1030" stroke="#543749"/>
<text x="40" y="6" class="num">${name}</text>${bar(263, first)}<text class="sub" x="488" y="6">(${clickCount})</text>${bar(541, elapsed)}
<text x="786" y="7" class="num">${score}<tspan class="sub"> / ${count}</tspan></text>${marks}</g>`;
    })
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1070" height="${height}" viewBox="0 0 1070 ${height}" role="img" aria-labelledby="title desc">
<title id="title">OpenDive with Cua Driver on ${count} shared Windows tasks</title>
<desc id="desc">${series.map((s) => s.name + " passed " + s.score + " of " + count + ". Median first click " + seconds(s.first) + ", total " + seconds(s.elapsed) + ".").join(" ")}</desc>
<defs><linearGradient id="bg" x2="1" y2=".6"><stop stop-color="#4d282f"/><stop offset=".46" stop-color="#291a2b"/><stop offset="1" stop-color="#382034"/></linearGradient><linearGradient id="heat"><stop stop-color="#ff6743"/><stop offset="1" stop-color="#ffba72"/></linearGradient><linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffbf70"/><stop offset="1" stop-color="#ff6942"/></linearGradient><clipPath id="disc"><circle cx="64" cy="50" r="24"/></clipPath></defs>
<style>text{font-family:Arial,sans-serif;fill:#fff6e8}.sub{font-size:18px;font-weight:400;fill:#ead2d9}.num{font-size:23px;font-weight:700}.head{font-size:18px;fill:#ffc490;font-weight:600}</style>
<rect width="1070" height="${height}" rx="26" fill="url(#bg)"/><path d="M40 26h48v26H40z M40 56h48v6H40z M40 66h48v4H40z M40 73h48v2H40z" clip-path="url(#disc)" fill="url(#sun)"/>
<text x="104" y="60" style="font-size:30px;font-weight:700">OpenDive</text>
<text x="1030" y="56" text-anchor="end" class="sub">v${version} · Cua Driver ${driver} · Windows x64 · ${date(false)}</text>
<text x="40" y="118" class="head">Model</text><text x="263" y="118" class="head">First click (samples)</text><text x="541" y="118" class="head">Total time</text><text x="786" y="118" class="head">Tasks passed</text>
${rows}
<path d="M40 ${height - 78}H1030" stroke="#674454"/>
<text x="40" y="${height - 44}" class="sub">Each model tried the same ${count} tasks in a test window. The list changed order after the first read.</text>
<text x="40" y="${height - 19}" class="sub">Median total includes failures. First click excludes attempts without a click. Each filled mark is a pass.</text>
</svg>\n`;
}

function section(fr = false) {
  const t = (en, local) => (fr ? local : en);
  const first = t("First click", "Premier clic"),
    total = t("Total time", "Durée totale");
  const reasons = {
    passed: t("Passed", "Réussi"),
    noClick: t("No click", "Aucun clic"),
    item: t("Wrong item", "Mauvais élément"),
    action: t("Wrong action", "Mauvaise action"),
    unfinished: t("Missing second click", "Second clic absent"),
    review: t("Needs review", "À vérifier"),
    code: t("Code missing or incorrect", "Code absent ou erroné"),
    unread: t("No window read", "Fenêtre non lue"),
    unchanged: t("No reorder", "Ordre inchangé"),
    extra: t("Extra click", "Clic en trop"),
    unconfirmed: t("No confirmation", "Sans confirmation"),
  };
  const modelRows = series
    .map((s) => {
      const marks = s.shared
        .map((r) => `<i class="${r.passed ? "hit" : "miss"}"></i>`)
        .join("");
      const time = (key) =>
        `<span class="perf-time perf-${key}"><strong>${seconds(s[key], fr)}</strong><span class="perf-track" aria-hidden="true"><i style="width:${width(s[key])}%"></i></span></span>`;
      const detail = s.shared
        .map((r, i) => {
          const task = tasks[i];
          return `<tr><th scope="row" data-label="${t("Requested", "Demande")}">${i + 1}. ${esc(task.expected.join(" → "))}</th><td data-label="${t("Observed", "Observé")}">${esc(r.clicks.join(" → ")) || "—"}</td><td class="${r.passed ? "ok" : "failed"}">${reasons[r.reason]}</td><td><span class="perf-first">${seconds(r.firstMs, fr)}</span><span class="perf-elapsed">${seconds(r.elapsedMs, fr)}</span></td></tr>`;
        })
        .join("\n");
      return `<details class="perf-detail">
<summary class="perf-result"><span class="perf-name">${s.name}<small class="perf-first">${s.clickCount}/${count} ${t("with a click", "avec clic")}</small></span><span class="perf-times">${time("elapsed")}${time("first")}</span><span class="perf-score"><strong>${s.score}<small> / ${count}</small></strong><span aria-hidden="true">${marks}</span></span></summary>
<table aria-label="${s.name}"><thead><tr><th scope="col">${t("Requested", "Demande")}</th><th scope="col">${t("Observed clicks", "Clics observés")}</th><th scope="col">${t("Result", "Résultat")}</th><th scope="col"><span class="perf-first">${first}</span><span class="perf-elapsed">${total}</span></th></tr></thead>
<tbody>${detail}</tbody></table>
</details>`;
    })
    .join("\n");
  const radio = (key, label) =>
    `<label><input type="radio" name="timing" value="${key}"${key === "elapsed" ? " checked" : ""}><span>${label}</span></label>`;
  const prefix = fr ? "../" : "";
  return `<section class="wrap performance" id="latency">
<div class="perf-intro"><div><div class="eyebrow">${t("Performance", "Performances")} · OpenDive ${version} · <time datetime="${measuredOn}">${date(fr)}</time></div>
<h2>${t("Speed and <em>accuracy.</em>", "Vitesse et <em>précision.</em>")}</h2></div>
<p>${t(`We gave ${series.length} models the same ten tasks in a Windows test window. After Cua Driver read the controls, the list changed order. Each model had to select the right item, click the requested action and return a fresh code.`, `Nous avons confié les mêmes dix tâches à ${series.length} modèles dans une fenêtre de test Windows. Après la première lecture par Cua Driver, la liste changeait d’ordre. Chaque modèle devait sélectionner le bon élément, cliquer sur l’action demandée et renvoyer un nouveau code.`)}</p></div>
<div class="perf-card">
<div class="perf-controls"><div class="perf-platform"><img width="34" height="34" src="${prefix}sun.svg" alt=""><span>Cua Driver ${driver}<small>Windows x64 · ${count * series.length} ${t("attempts", "essais")}</small></span></div>
<div class="perf-switch" role="group" aria-label="${t("Median time", "Durée médiane")}">${radio("elapsed", total)}${radio("first", first)}</div></div>
<div class="perf-labels"><span>${t("Model", "Modèle")}</span><span>${t("Median time", "Durée médiane")}</span><span>${t("Tasks passed", "Tâches réussies")}</span></div>
${modelRows}
<div class="perf-caption">${t("Expand a model to see each task. Each filled mark is a pass. Total time includes early stops and failures. First-click times only cover attempts with a click.", "Ouvrez une ligne pour voir le détail des clics. Chaque trait plein représente une réussite. La durée totale inclut les arrêts précoces et les échecs. Le délai du premier clic exclut les essais sans clic.")}</div>
</div>
<p class="perf-note">${t("One attempt per task and model, with sample data and typed commands. The clock starts after window selection. Up to four tests ran at once. These results cover background control only. Voice and full desktop control can behave differently.", "Un essai par tâche et par modèle, avec des données fictives et des commandes écrites. Le chronomètre démarre après la sélection de la fenêtre. Jusqu’à quatre essais ont tourné en parallèle. Ces résultats concernent le contrôle en arrière-plan. La voix et le pilotage du bureau entier peuvent donner des résultats différents.")}</p>
<div class="perf-links"><a href="${method}">${t("Method and limitations", "Méthode et limites")} ↗</a><a href="${prefix}${file}">${t("Raw data", "Données brutes")} ↗</a><a href="benchmarks/">${t("Qwen3-VL 2B vs 4B · 72 attempts", "Qwen3-VL 2B et 4B · 72 essais")} →</a><a href="${prefix}inside-opendive/">${t("Voice benchmarks", "Mesures vocales")} →</a></div>
</section>`;
}
function markdown() {
  return [
    `[OpenDive ${version}](https://github.com/elreco/opendive/tree/${revision}) · Cua Driver ${driver} · ${date(false)} · Windows x64 · [Per-task results](${file})`,
    "",
    "| Model | Passed | Both clicks correct | First click (samples) | Total, all attempts | Total, passes only |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    ...series.map(
      (s) =>
        `| ${s.name} | ${s.score}/${count} | ${s.effects}/${count} | ${seconds(s.first)} (${s.clickCount}) | ${seconds(s.elapsed)} | ${seconds(s.successTime)} |`,
    ),
  ].join("\n");
}
module.exports = { seconds, graphic, section, markdown, file };
