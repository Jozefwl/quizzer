// Runs before the first paint. Saved choice first, then what the system prefers.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('quizzer-theme'); } catch (e) { /* storage is blocked */ }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
