// Both inputs and all outcomes stay accessible without JavaScript.
const filters = document.querySelector(".lab-controls");
const cards = document.querySelectorAll(".lab-score");
const size = document.getElementById("lab-size");
const input = document.getElementById("lab-input");
const params = new URL(window.location.href).searchParams;
if (params.get("size") === "2B" || params.get("size") === "4B")
  size.value = params.get("size");
if (params.get("hints") === "on") input.value = "true";
else if (params.get("hints") === "off") input.value = "false";
function filterScores() {
  let passed = 0,
    attempts = 0;
  for (const card of cards) {
    const data = card.dataset;
    card.hidden = Boolean(
      (size.value && data.size !== size.value) ||
      (input.value && data.input !== input.value),
    );
    if (card.hidden) continue;
    passed += Number(data.passed);
    attempts += Number(data.attempts);
  }
  const label =
    document.documentElement.lang === "fr"
      ? "essais réussis"
      : "attempts passed";
  document.getElementById("lab-total").value =
    passed + " / " + attempts + " " + label;
}
function syncUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("size");
  url.searchParams.delete("hints");
  if (size.value) url.searchParams.set("size", size.value);
  if (input.value === "true") url.searchParams.set("hints", "on");
  else if (input.value === "false") url.searchParams.set("hints", "off");
  window.history.replaceState(null, "", url.href);
}
filters.addEventListener("change", () => {
  filterScores();
  syncUrl();
});
window.addEventListener("pageshow", filterScores);
filters.hidden = false;
filterScores();
