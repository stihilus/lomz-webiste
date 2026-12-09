// GoatCounter: privacy-friendly visit stats, no cookies.
// Dashboard: https://lomz.goatcounter.com
// Imported by footer.js, so every page with <site-footer> is counted.
// Standalone pages without the footer carry the same <script> tag directly.
if (!document.querySelector('script[data-goatcounter]')) {
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = 'https://lomz.goatcounter.com/count';
  document.head.appendChild(s);
}
