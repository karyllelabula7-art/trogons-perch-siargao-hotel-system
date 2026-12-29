(() => {
  const placeholders = document.querySelectorAll('[data-site-footer]');
  const scriptUrl = document.currentScript && document.currentScript.src;
  if (!scriptUrl) {
    console.error('[Site Footer] Could not determine the application root.');
    return;
  }

  const siteRoot = new URL('../../', scriptUrl);
  const url = path => new URL(path, siteRoot).href;
  const year = new Date().getFullYear();
  const phoneLink = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

  fetch(url('backend/api/public/system-settings.php'), {
    credentials: 'same-origin',
    cache: 'no-store',
  }).then(async (response) => {
    const result = await response.json();
    if (!response.ok || !result.success || !result.settings) {
      throw new Error(result.message || 'Public contact details could not be loaded.');
    }
    const settings = result.settings;
    document.querySelectorAll('[data-resort-contact="email"]').forEach((element) => {
      element.textContent = settings.resort_email;
      if (element instanceof HTMLAnchorElement) element.href = `mailto:${settings.resort_email}${element.search}`;
    });
    document.querySelectorAll('[data-resort-contact="phone"]').forEach((element) => {
      element.textContent = settings.resort_phone;
      if (element instanceof HTMLAnchorElement) element.href = phoneLink(settings.resort_phone);
    });
    document.querySelectorAll('[data-resort-contact="address"]').forEach((element) => {
      element.textContent = settings.resort_address;
    });
    document.querySelectorAll('[data-resort-map]').forEach((element) => {
      if (element instanceof HTMLAnchorElement) {
        element.href = `https://maps.google.com/?q=${encodeURIComponent(settings.resort_address)}`;
      }
    });
  }).catch((error) => {
    console.error('[Site Contact Settings]', error);
  });

  const publicFooter = `
    <footer class="site-footer-v2" aria-label="Site footer">
      <div class="container footer-v2-grid">
        <div>
          <h3 class="footer-v2-brand__name">Trogon's Perch</h3>
          <p class="footer-v2-brand__desc">An eco-luxury coastal sanctuary in Siargao Island, Philippines. Designed with coastal silence and island harmony.</p>
          <div class="footer-v2-socials">
            <a href="https://www.facebook.com/trogonsperch" class="footer-v2-social" aria-label="Trogon's Perch on Facebook" target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
            </a>
          </div>
        </div>
        <div>
          <h4 class="footer-v2-title">QUICK LINKS</h4>
          <ul class="footer-v2-links">
            <li><a href="${url('index.html')}">Home</a></li>
            <li><a href="${url('pages/public/accommodations/accommodations.html')}">Accommodations</a></li>
            <li><a href="${url('pages/public/experiences/experiences.html')}">Experiences</a></li>
            <li><a href="${url('pages/public/gallery/gallery.html')}">Gallery</a></li>
            <li><a href="${url('pages/public/menu/menu.html')}">Food &amp; Drinks</a></li>
            <li><a href="${url('pages/public/about/about.html')}">About Us</a></li>
          </ul>
        </div>
        <div>
          <h4 class="footer-v2-title">GUEST ACCESS</h4>
          <ul class="footer-v2-links">
            <li><a href="${url('pages/auth/login/login.html')}">Sign In</a></li>
            <li><a href="${url('pages/auth/register/register.html')}">Register Account</a></li>
            <li><a href="${url('pages/customer/dashboard/dashboard.html')}">Customer Dashboard</a></li>
          </ul>
        </div>
        <div>
          <h4 class="footer-v2-title">CONTACT US</h4>
          <ul class="footer-v2-links">
            <li><a href="tel:+639151228619" data-resort-contact="phone">0915 122 8619</a></li>
            <li><a href="mailto:trogonsperchsiargao@gmail.com" data-resort-contact="email">trogonsperchsiargao@gmail.com</a></li>
            <li><a href="${url('pages/public/contact/contact.html')}">Send an inquiry</a></li>
          </ul>
        </div>
      </div>
      <div class="container footer-v2-bottom">
        <span>&copy; ${year} Trogon's Perch Siargao. All Rights Reserved.</span>
        <div>
          <a href="${url('pages/legal/privacy-policy.html')}">Privacy Policy</a>
          <a href="${url('pages/legal/terms-of-service.html')}">Terms of Service</a>
        </div>
      </div>
    </footer>
  `;

  const compactFooter = `
    <footer class="site-footer-v2 site-footer-v2--compact" aria-label="Site footer">
      <div class="container footer-v2-bottom">
        <span>&copy; ${year} Trogon's Perch Siargao. All Rights Reserved.</span>
        <div>
          <a href="${url('index.html')}">Home</a>
          <a href="${url('pages/public/contact/contact.html')}">Contact</a>
          <a href="${url('pages/legal/privacy-policy.html')}">Privacy Policy</a>
          <a href="${url('pages/legal/terms-of-service.html')}">Terms of Service</a>
        </div>
      </div>
    </footer>
  `;

  const legalFooter = `
    <footer class="legal-footer">
      <span>&copy; ${year} Trogon's Perch Siargao. All rights reserved.</span>
      <nav class="legal-footer__links" aria-label="Footer links">
        <a href="${url('index.html')}">Home</a>
        <a href="${url('pages/public/contact/contact.html')}">Contact</a>
        <a href="${url('pages/legal/privacy-policy.html')}">Privacy Policy</a>
        <a href="${url('pages/legal/terms-of-service.html')}">Terms of Service</a>
      </nav>
    </footer>
  `;

  placeholders.forEach(placeholder => {
    const markup = placeholder.dataset.siteFooter === 'legal'
      ? legalFooter
      : placeholder.dataset.siteFooter === 'compact'
        ? compactFooter
        : publicFooter;
    placeholder.outerHTML = markup;
  });
})();
