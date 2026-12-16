// Motyw strony idzie za motywem okna, który proces główny ustawia z Ustawień (jasny, ciemny albo jak system).
// Wczytywany w <head>, żeby przy starcie nie mignął zły kolor.
(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const set = () => { document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light'; };
  set();
  dark.addEventListener('change', set);
})();
