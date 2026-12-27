const dataset = require("../docs/benchmarks/local-vision.json");
const tasks = [
  ["Review a receipt for 42", "Vérifier un reçu de 42"],
  ["Connect a rectangle to Output", "Relier un rectangle à Output"],
  ["Find the meeting agenda", "Retrouver l’ordre du jour"],
  ["Pin a file after loading", "Épingler un fichier après chargement"],
  ["Find Release after a reorder", "Retrouver Release après un déplacement"],
  ["Preview a draft for Paris", "Prévisualiser un brouillon pour Paris"],
];
const median = (values) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
};
function report(model, labels) {
  const rows = model.runs.flat().filter((r) => r.labels === labels);
  const passes = rows.filter((r) => r.outcome === "passed");
  return {
    model,
    labels,
    rows,
    passed: passes.length,
    ms: median(passes.map((r) => r.elapsedMs)),
    tasks: tasks.map((_, i) => rows.filter((r) => r.id === 51 + i)),
  };
}
const reports = [true, false].flatMap((labels) =>
  dataset.models.map((m) => report(m, labels)),
);
function comparison(fr, t) {
  const format = (ms) =>
    ms === null
      ? "—"
      : (ms / 1000).toFixed(2).replace(".", fr ? "," : ".") + " s";
  return `<div class="lab-controls" hidden>
<label>${t("Model", "Modèle")}<select id="lab-size"><option value="">${t("Both sizes", "Les deux tailles")}</option>${dataset.models.map((m) => `<option>${m.size}</option>`).join("")}</select></label>
<label>${t("What the model sees", "Entrée du modèle")}<select id="lab-input"><option value="">${t("Both inputs", "Les deux entrées")}</option><option value="true">${t("Images + hints", "Images + indices")}</option><option value="false">${t("Images only", "Images seules")}</option></select></label>
<output aria-live="polite" id="lab-total"></output></div>
<div class="lab-scores">${reports
    .map(
      ({
        model,
        labels,
        passed,
        rows,
        ms,
        tasks: groups,
      }) => `<section class="lab-score" data-size="${model.size}" data-input="${labels}" data-passed="${passed}" data-attempts="${rows.length}">
<div class="lab-model">Qwen3-VL ${model.size} <span>${labels ? t("Images + hints", "Images + indices") : t("Images only", "Images seules")}</span></div>
<div class="lab-count"><b>${passed}<small> / ${rows.length}</small></b><span>${format(ms)} · ${t("median success", "médiane des succès")}</span></div>
<meter min="0" max="${rows.length}" value="${passed}" aria-label="${t("Completed tasks", "Tâches réussies")}"></meter>
<details><summary>${t("Inspect the six tasks", "Détail des six tâches")}</summary>
${groups.map((runs, i) => `<div class="lab-task"><strong>${tasks[i][+fr]}</strong>${runs.map((r) => `<span class="${r.outcome === "passed" ? "hit" : "miss"}">${r.outcome === "passed" ? format(r.elapsedMs) : r.outcome}</span>`).join("")}</div>`).join("")}
</details></section>`,
    )
    .join("")}</div>`;
}
function outcomeGlossary(t) {
  return `<section class="lab-copy lab-outcome-guide" aria-labelledby="benchmark-outcome-guide-title">
<h2 id="benchmark-outcome-guide-title">${t("What do these failure labels mean?", "Que signifient ces libellés d’échec ?")}</h2>
<dl>
<dt><code>wrong-target</code></dt>
<dd>${t("A click selected a different target from the expected step.", "Un clic a sélectionné une autre cible que celle prévue.")} <strong>${t("Example:", "Exemple :")}</strong> ${t("The task expected “Settings,” but the run clicked “Help.”", "La tâche attendait « Paramètres », mais le test a cliqué sur « Aide ».")}</dd>
<dt><code>incomplete</code></dt>
<dd>${t("The task did not finish its expected sequence or show the final confirmation.", "Le scénario n’a pas terminé la séquence prévue ou n’a pas affiché la confirmation finale.")} <strong>${t("Example:", "Exemple :")}</strong> ${t("It made the first of two required selections, then stopped.", "Il a fait la première de deux sélections requises, puis s’est arrêté.")}</dd>
<dt><code>unsupported-action</code></dt>
<dd>${t("An action was outside what this task accepted at that step, or the run reached its action limit.", "Une action n’était pas autorisée par cette tâche à cette étape, ou le test a atteint sa limite d’actions.")} <strong>${t("Example:", "Exemple :")}</strong> ${t("The task expected a button click, but the run tried to scroll. This is a limit of the benchmark fixture, not a limit on what OpenDive can do.", "La tâche attendait un clic sur un bouton, mais le test a essayé de faire défiler l’écran. Cette limite appartient au scénario de test, pas aux capacités d’OpenDive.")}</dd>
</dl></section>`;
}
function build({ render, repo, base }) {
  for (const fr of [false, true]) {
    const t = (en, frText) => (fr ? frText : en);
    const lang = t("en", "fr");
    function page(pair, title, description, heading, body) {
      const slug = (fr ? "fr/" : "") + pair;
      const root = "../".repeat(slug.split("/").length - 1),
        local = root + (fr ? "fr/" : "");
      render(
        slug,
        title,
        description,
        `<div class="lab wrap">
 <nav class="lab-nav" aria-label="${t("Explore OpenDive", "Explorer OpenDive")}">${[
   ["benchmarks/", t("Benchmarks", "Mesures")],
   ["community/", t("Community", "Communauté")],
   ["guides/desktop-agents/", t("Compare agents", "Comparer les agents")],
 ]
   .map(
     ([href, name]) =>
       `<a href="${local + href}"${href === pair ? ' aria-current="page"' : ""}>${name}</a>`,
   )
   .join(
     "",
   )}<a hreflang="${t("fr", "en")}" href="${root + (fr ? "" : "fr/") + pair}">${t("Français", "English")} ↗</a></nav>
 <h1>${heading}</h1>${body(root, local)}</div>`,
        { pair, lang, crumb: [[title.split(" | ")[0], slug]] },
      );
    }
    page(
      "benchmarks/",
      t(
        "Qwen3-VL 2B vs 4B for local desktop tasks | OpenDive",
        "Qwen3-VL 2B ou 4B pour piloter un PC en local | OpenDive",
      ),
      t(
        "Compare 72 local attempts on six changing screens. Filter by model and button hints, check median times and memory, then reproduce the test on your own hardware.",
        "Comparez 72 essais locaux sur six écrans interactifs. Filtrez les modèles et les indices, consultez la durée et la mémoire, puis reproduisez le test sur votre PC.",
      ),
      t(
        "Can a local model <em>finish the task?</em>",
        "Un modèle local peut-il <em>aller au bout ?</em>",
      ),
      (root, local) => `
 <div class="lab-lede"><div><p>${t("A list moves before the first click. Can a small vision model still pick the right row? We ran six tasks three times on each of four setups. Every pass required the correct sequence and the final confirmation code.", "Une liste change juste avant le clic. Le modèle retrouve-t-il la bonne ligne ? Nous avons répété six tâches trois fois dans quatre configurations. Pour réussir, il fallait effectuer les bonnes actions et lire le code de confirmation final.")}</p>
 <p class="lab-note">${dataset.date} · RTX 2080 · Windows · llama.cpp<br>${t("Local inference. No API charge. Electricity excluded.", "Calcul local, sans frais d’API. Électricité exclue.")}</p></div>
 <figure><video controls preload="none" poster="${root}benchmarks/reorder.jpg" aria-label="${t("How Qwen picked the moved row", "Comment Qwen a retrouvé la ligne déplacée")}"><source src="${root}benchmarks/reorder.mp4" type="video/mp4"><track kind="captions" srclang="${lang}" label="${t("English", "Français")}" src="${root}benchmarks/reorder${fr ? ".fr" : ""}.vtt" default></video>
 <figcaption>${t("2B with hints · Separate replay, slowed down with click markers. The test deliberately withholds the first click.", "2B avec indices · Prise distincte, ralentie avec repères de clics. Le test bloque volontairement le premier clic.")}</figcaption></figure></div>
 <h2>${t("Completed tasks", "Tâches réussies")}</h2>
 ${comparison(fr, t)}
 ${outcomeGlossary(t)}
 <div class="lab-copy"><p>${t("Hints add visible button names, coordinates and input focus to the screenshot. The 2B result stayed at 12/18, but it found the moved row with hints and missed the delayed file. The 4B model finished 18/18 with hints and 14/18 without.", "Les indices ajoutent le nom et les coordonnées des boutons visibles ainsi que l’état du champ actif. Le 2B reste à 12/18 mais retrouve la ligne déplacée avec les indices et rate le fichier retardé. Le 4B réussit 18/18 avec les indices et 14/18 sans.")}</p>
 <p>${t("Times include the model’s final reply on successful attempts only. Different tasks can pass in each group. A wrong target, unsupported action or unfinished sequence counts as a failure. Repeating six layouts does not measure reliability across arbitrary apps.", "Les durées comprennent la réponse finale sur les essais réussis. Les tâches réussies peuvent varier selon le groupe. Une cible incorrecte, une action non prise en charge ou un parcours incomplet comptent comme un échec. Six scénarios répétés ne suffisent pas à prédire les performances dans toutes les applications.")}</p>
 <h2>${t("What ran locally", "Le matériel et le protocole")}</h2>
 <p>${t("OpenDive sent screenshots from a hidden 900 × 600 Electron test window to a local model. The test injected input into that window. It bypassed native Cua Driver input, voice, application startup and approvals.", "OpenDive a transmis au modèle local les captures d’une fenêtre de test Electron masquée de 900 × 600 pixels. Le test y injectait les actions. Il excluait le pilotage natif par Cua Driver, la voix, le démarrage des applications et les confirmations.")}</p>
 <p>${dataset.hardware} · ${dataset.server} · Q4_K_M · mmproj Q8_0</p>
 ${dataset.models.map((m) => `<p><a href="https://huggingface.co/Qwen/Qwen3-VL-${m.size}-Instruct-GGUF/tree/${m.revision}">Qwen3-VL ${m.size}</a> · ${m.peakServerMiB} MiB ${t("server RAM", "RAM du serveur")} · ${m.peakDeviceMiB} MiB ${t("whole GPU", "GPU entier")}</p>`).join("")}
 <p class="lab-note">${t("Sampled peaks during the runs. RAM is the llama-server working set. GPU memory includes Windows and other processes. These values are not minimum requirements.", "Pics échantillonnés pendant les essais. La RAM correspond à la mémoire résidente de llama-server. La mémoire vidéo inclut Windows et les autres processus. Ces chiffres ne définissent pas une configuration minimale.")}</p>
 <h2>${t("Try your hardware", "Tester sa machine")}</h2>
 <p>${t("Start a local vision server, follow the reproduction guide, then share the six anonymous task results. You can also run the fixture check without downloading a model.", "Démarrez un serveur de vision local, suivez le protocole et partagez les six résultats anonymes. Vous pouvez aussi vérifier les scénarios sans télécharger de modèle.")}</p>
 <div class="lab-links"><a href="${root}benchmarks/local-vision.json">${t("Raw results", "Résultats bruts")} ↓</a><a href="${repo}/blob/main/docs/benchmarks/local-vision.md">${t("Reproduction guide", "Protocole")} ↗</a><a href="${repo}/issues/new?template=benchmark.yml">${t("Share a run", "Partager un essai")} ↗</a><a href="${local}community/">${t("More projects", "Autres projets")} →</a></div></div>`,
    );

    page(
      "community/",
      t(
        "Contribute to OpenDive | Desktop automation projects",
        "Contribuer à OpenDive | Projets de contrôle du bureau",
      ),
      t(
        "Run three free desktop experiments, see the roadmap and find beginner-friendly issues in an open-source computer use project built with Cua Driver.",
        "Essayez trois expériences gratuites, découvrez la feuille de route et choisissez une première contribution à cet agent de bureau open source basé sur Cua Driver.",
      ),
      t("Build <em>with us.</em>", "Construisons <em>ensemble.</em>"),
      (root, local) => `
 <p class="lab-intro">${t("Start with a small experiment. Each one has a result you can check without an API key.", "Commencez par une petite expérience. Chaque résultat se vérifie sans clé API.")}</p>
 <div class="lab-cards">${[
   [
     t("Catch a false save", "Détecter une fausse sauvegarde"),
     t(
       "Pick a failure and click Save draft once. Compare the badge with Check stored draft. Would you retry?",
       "Choisissez une panne et cliquez sur Save draft une fois. Comparez le message avec Check stored draft. Faut-il réessayer ?",
     ),
     root + "guides/vibe-coding/#draft-lab",
     t("Open the lab", "Ouvrir le test"),
   ],
   [
     t("Move a page by voice", "Défiler à la voix"),
     t(
       "Open a long test page. Type “scroll down” into the bar. Check the first visible line. Try the same phrase with local Whisper.",
       "Ouvrez une longue page. Saisissez « scroll down » dans la barre et vérifiez la première ligne visible. Réessayez à la voix avec Whisper en local.",
     ),
     root + "guides/commands/",
     t("Local commands", "Commandes locales"),
   ],
   [
     t("Test a moving row", "Suivre une ligne mobile"),
     t(
       "Run the isolated tests with npm run bench -- --stress. The built-in check follows a moved row. Add a local model to compare decisions.",
       "Lancez les tests isolés avec npm run bench -- --stress. Le contrôle intégré suit une ligne déplacée. Ajoutez un modèle local pour comparer ses décisions.",
     ),
     local + "benchmarks/",
     t("See the results", "Voir les résultats"),
   ],
 ]
   .map(
     ([label, desc, url, cta], i) =>
       `<div><span>0${i + 1}</span><h2>${label}</h2><p>${desc}</p><a href="${url}">${cta} →</a></div>`,
   )
   .join("")}</div>
 <div class="lab-copy"><h2>${t("Desktop reliability roadmap", "Feuille de route du pilotage")}</h2>
 <p>${t("These three questions guide our work on desktop control with Cua Driver. Each link opens the current discussion and acceptance criteria.", "Ces trois questions orientent nos travaux sur le contrôle par Cua Driver. Chaque lien mène à la discussion et aux critères de validation.")}</p>
 <ol class="lab-path">${[
   [
     56,
     t(
       "Can a follow-up find the same item after a reorder?",
       "Une demande de suivi retrouve-t-elle le bon élément après un tri ?",
     ),
   ],
   [
     59,
     t(
       "Did the intended change happen exactly once?",
       "L’effet recherché a-t-il eu lieu une seule fois ?",
     ),
   ],
   [
     61,
     t(
       "Can a person take over while the agent is working?",
       "Peut-on reprendre la main pendant une action ?",
     ),
   ],
 ]
   .map(
     ([n, label]) =>
       `<li><a href="${repo}/issues/${n}">#${n} · ${label} ↗</a></li>`,
   )
   .join("")}</ol>
 <h2>${t("Small changes, real impact", "Des contributions concrètes")}</h2>
 <p>${t("Recent contributors improved the window picker, Windows downloads and Markdown tables. Open their pull requests to see the tests and review process.", "Des contributeurs ont amélioré la recherche de fenêtres, les téléchargements Windows et les tableaux Markdown. Leurs PR montrent les tests et la revue du code.")}</p>
 <div class="lab-links">${[
   [142, "mannubaveja007"],
   [141, "NaavyaV"],
   [136, "ReeceHarding"],
 ]
   .map(([n, author]) => `<a href="${repo}/pull/${n}">@${author} · #${n}</a>`)
   .join("")}</div>
 <p>${t("Pick an unclaimed issue, describe your approach and submit a small pull request. To add an experiment, include the starting state, the action and what to verify. Use fictional data.", "Choisissez un sujet libre, décrivez votre approche et proposez une petite PR. Pour ajouter une expérience, précisez l’état initial, l’action et le résultat à vérifier. Utilisez des données fictives.")}</p>
 <div class="lab-links"><a href="${repo}/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22">${t("Good first issues", "Premières contributions")} ↗</a><a href="${repo}/blob/main/CONTRIBUTING.md">${t("Contributing guide", "Guide de contribution")} ↗</a><a href="${repo}/discussions/51">${t("Suggest a test", "Proposer un test")} ↗</a></div></div>`,
    );
    page(
      "guides/desktop-agents/",
      t(
        "OpenDive vs OpenSky | Open-source computer use agents",
        "OpenDive ou OpenSky | Agents de bureau open source",
      ),
      t(
        "Compare OpenDive and OpenSky for ChatGPT sign-in, offline voice control and first-run setup. Try a local desktop task or connect Claude Code over MCP.",
        "Comparez OpenDive et OpenSky pour la connexion ChatGPT, la voix hors ligne et le premier démarrage. Essayez Ollama sur CPU ou reliez Claude Code par MCP.",
      ),
      t("OpenDive <em>or OpenSky?</em>", "OpenDive <em>ou OpenSky ?</em>"),
      (root, local) => `
 <div class="lab-copy"><p>${t("Both are open-source desktop agents for Windows, macOS and Linux. Both support voice, typed requests, ChatGPT sign-in and local vision models. The easiest way to choose is to try the same short task on each.", "Ces deux agents open source pour Windows, macOS et Linux acceptent la voix, le texte, la connexion ChatGPT et les modèles de vision locaux. Pour choisir, essayez la même tâche courte avec les deux.")}</p>
 <h2>${t("Which setup fits?", "Quelle configuration choisir ?")}</h2>
 <p><a href="https://github.com/saadkamal/opensky/blob/e21779ec5f86165a6c8312ec4ce0a88df6f061bf/README.md">OpenSky 0.9.18</a> ${t("walks through microphone setup and three practice requests. Its documentation lists signed Mac and Windows builds and an integrated local Qwen3-VL 2B option.", "guide le réglage du micro et propose trois exercices. Sa documentation indique des versions signées pour Mac et Windows et une option Qwen3-VL 2B intégrée.")}</p>
 <p>${t("OpenDive uses Cua Driver for standard desktop actions. Start with a typed local command, sign into ChatGPT through Codex subject to your plan limits, or connect a coding assistant over MCP. To compare screen sharing and offline options with OpenAI’s product, read our", "OpenDive utilise Cua Driver pour les actions standard. Commencez par une commande locale, connectez ChatGPT via Codex dans les limites de votre forfait ou reliez un assistant de code par MCP. Pour comparer le partage d’écran et les options hors ligne, lisez notre")} <a href="${root}openai-skydive-alternative/">${t("OpenAI Skydive comparison", "comparaison avec OpenAI Skydive")}</a>.</p>
 <h2>${t("Can I use Ollama without a dedicated GPU?", "Utiliser Ollama sans carte graphique dédiée")}</h2>
 <p>${t("After installing Ollama, download a small vision model. Set OLLAMA_NO_CLOUD=1 for the Ollama service and restart it. In OpenDive choose Settings → Connection → Ollama and select the downloaded model.", "Après installation d’Ollama, téléchargez un petit modèle de vision. Définissez OLLAMA_NO_CLOUD=1 pour le service Ollama et redémarrez-le. Dans OpenDive, choisissez Settings → Connection → Ollama et sélectionnez le modèle téléchargé.")}</p>
 <pre><code>ollama pull qwen3-vl:2b-instruct</code></pre>
 <p>${t("Show a sample page and ask which buttons are visible. Run", "Affichez une page de test et demandez quels boutons sont visibles. Exécutez")} <code>ollama ps</code>. ${t("Check the PROCESSOR column for CPU use. Response time depends on available memory and processor speed. Our GPU timings cannot predict CPU performance. Add Whisper for local speech after testing vision.", "Vérifiez la colonne PROCESSOR pour voir si le CPU travaille. La rapidité dépend du processeur et de la mémoire disponible. Nos mesures GPU ne prédisent pas la vitesse sur CPU. Ajoutez Whisper pour la voix locale une fois la vision testée.")} <a href="https://docs.ollama.com/faq">Ollama FAQ ↗</a></p>
 <h2>${t("Connect Claude Code over MCP", "Connecter Claude Code par MCP")}</h2>
 <p>${t("Use a trusted checkout with Node.js 24 and npm ci. Quit OpenDive, including its tray process. In your test project, replace the example path with the absolute path to the launcher.", "Utilisez une copie de confiance du dépôt avec Node.js 24 et npm ci. Quittez OpenDive, y compris dans la zone de notification. Depuis le projet de test, remplacez le chemin indiqué par le chemin absolu du lanceur.")}</p>
 <pre><code>claude mcp add --transport stdio opendive -- node "/path/to/opendive/bin/opendive.cjs" mcp
claude mcp get opendive</code></pre>
 <p>${t("Ask for session_status first. Clear private windows before approving desktop_observe. Your MCP client may send the screenshot to its provider. Each approved action needs a fresh observation. Use a disposable document and verify the result after reopening it.", "Commencez par session_status. Masquez vos données privées avant d’autoriser desktop_observe. Le client MCP peut envoyer la capture à son fournisseur. Chaque action approuvée demande une observation récente. Utilisez un document jetable et vérifiez le résultat après réouverture.")}</p>
 <div class="lab-links"><a href="https://code.claude.com/docs/en/mcp">Claude Code MCP ↗</a><a href="${root}guides/desktop-mcp/">${t("Desktop MCP guide", "Guide MCP")} →</a><a href="${local}benchmarks/">${t("Compare local models", "Comparer les modèles locaux")} →</a><a href="${root}download/">${t("Download OpenDive", "Télécharger OpenDive")} ↓</a></div></div>`,
    );
  }
}
module.exports = build;
