// ft-legal.js : legal pages — fill date, year, and highlight the active TOC link on scroll.
(function () {
    var dateEl = document.getElementById('date');
    if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' });

    var yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    var secs = document.querySelectorAll('.lp-main section[id]');
    var links = document.querySelectorAll('.lp-toc a');
    if (!secs.length || !links.length) return;

    function onScroll() {
        var cur = '';
        secs.forEach(function (s) { if (window.scrollY >= s.offsetTop - 100) cur = s.id; });
        links.forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#' + cur); });
    }
    document.addEventListener('scroll', onScroll, { passive: true });
}());
