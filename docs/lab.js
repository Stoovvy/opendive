// Both inputs and all outcomes stay accessible without JavaScript.
const filters = document.querySelector(".lab-controls");
const cards = document.querySelectorAll(".lab-score");
const size = document.getElementById("lab-size");
const input = document.getElementById("lab-input");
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
filters.addEventListener("change", filterScores);
window.addEventListener("pageshow", filterScores);
filters.hidden = false;
filterScores();
