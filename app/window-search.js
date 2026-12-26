// Match window titles across case, Latin accents and equivalent Unicode forms.
function normalizeWindowSearch(value) {
  return value
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
function matchesWindow(label, query) {
  return normalizeWindowSearch(label).includes(
    normalizeWindowSearch(query).trim(),
  );
}
function filterWindowChoices(choices, query) {
  return choices.filter((choice) => matchesWindow(choice.label, query));
}
if (typeof module !== "undefined")
  module.exports = {
    normalizeWindowSearch,
    matchesWindow,
    filterWindowChoices,
  };
