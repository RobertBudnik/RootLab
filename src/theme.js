// The page theme follows the window theme, which the main process sets from Settings (light, dark or like the system).
// Loaded in <head>, so that the wrong colour does not flash at the start.
(() => {
  const root = document.documentElement;
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const set = () => {
    root.dataset.theme = dark.matches ? 'dark' : 'light';
    document.dispatchEvent(new Event('themechange'));
  };
  // The new theme spreads in a circle from the control that changed it. When the system changes it, the page fades.
  const frames = () => {
    const box = document.activeElement?.closest('#themebtn,[data-set="theme"]')?.getBoundingClientRect();
    if (!box?.width) return { opacity: [0, 1] };
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    return { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] };
  };
  set();
  dark.addEventListener('change', () => {
    if (calm.matches || document.hidden || !document.startViewTransition) return set();
    document.startViewTransition(set).ready
      .then(() => root.animate(frames(), { duration: 450, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }))
      .catch(() => {}); // a second quick change skips the first animation; the theme is set anyway
  });
})();
