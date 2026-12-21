/** Keep the Confidential Disclosure submission link aligned with the lab interface language. */
function updateNinaLinks() {
  document.querySelectorAll('[data-nina-report]').forEach(a => {
    a.href = 'https://raccontaci.nina.watch/#/submission?context=9c38a82e-5575-4083-8de5-f7cc132350d4';
  });
}
updateNinaLinks();
new MutationObserver(updateNinaLinks).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
