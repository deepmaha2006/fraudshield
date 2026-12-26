// js/fs-motion-pref.js : runs before first paint. Motion is on for everyone, with a switch in the header.
// The choice is remembered. (Windows "Animation effects: off" used to hide every scene on this page.)
(() => {
  let off = false;
  try { off = localStorage.getItem('fs-motion') === 'off'; } catch { /* storage unavailable */ }
  document.documentElement.classList.add('js', off ? 'motion-off' : 'motion-on');
})();
