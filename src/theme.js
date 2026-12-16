// The page theme follows the window theme, which the main process sets from Settings (light, dark or like the system).
// Loaded in <head>, so that the wrong colour does not flash at the start.
(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const set = () => { document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; };
  set();
  dark.addEventListener('change', set);
})();
