// legal-date.js : fills in the date on the Privacy and Terms pages (the CSP does not allow inline scripts).
document.getElementById('date').textContent = new Date().toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
