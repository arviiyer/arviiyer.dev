// Applies a saved theme choice before the page paints, so there is no flash of
// the wrong colors. Loaded from <head> as a tiny blocking script.
// No saved choice means "follow the system setting".
try {
  var saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') {
    document.documentElement.dataset.theme = saved;
  }
} catch (e) {
  // Storage can be unavailable (private mode, blocked). The system setting applies.
}
