// ft-pref.js : runs first, in <head>. Decides motion on/off before anything is drawn.
{
  const read = k => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const saved = read('fs-motion'),
    calm = saved ? saved === 'off' : matchMedia('(prefers-reduced-motion: reduce)').matches;
  let first = true;
  try {
    first = !sessionStorage.getItem('fs-loaded');
    sessionStorage.setItem('fs-loaded', '1');
  } catch {
    /* storage unavailable */
  }
  document.documentElement.classList.add(calm ? 'calm' : 'motion');
  if (!calm && first && !location.hash) document.documentElement.classList.add('loading');
  window.FTPref = { calm, loading: !calm && first && !location.hash };
}
