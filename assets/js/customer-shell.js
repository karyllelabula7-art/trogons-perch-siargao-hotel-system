/* ============================================================
   TROGON'S PERCH — CUSTOMER SHELL
   Builds sidebar, loads real session user, guards all pages
   ============================================================ */

const SESSION_API  = '../../../backend/api/auth/session.php';
const LOGOUT_API   = '../../../backend/api/auth/logout.php';
const LOGIN_PAGE   = '../../auth/login/login.html';
const LOGOUT_CONFIRMATION_URL = new URL('logout-confirmation.js?v=20261207a', document.currentScript.src).href;
let logoutConfirmationPromise = null;
let previousCustomerUnreadCount = null;

function askCustomerLogoutConfirmation() {
  if (window.TrogonsLogoutConfirmation) {
    return Promise.resolve(window.TrogonsLogoutConfirmation.ask());
  }
  if (!logoutConfirmationPromise) {
    logoutConfirmationPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = LOGOUT_CONFIRMATION_URL;
      script.onload = () => {
        if (window.TrogonsLogoutConfirmation) resolve(window.TrogonsLogoutConfirmation);
        else reject(new Error('The logout confirmation dialog could not be initialized.'));
      };
      script.onerror = () => reject(new Error('The logout confirmation dialog could not be loaded.'));
      document.head.append(script);
    });
  }
  return logoutConfirmationPromise
    .catch((error) => {
      logoutConfirmationPromise = null;
      throw error;
    })
    .then((confirmation) => confirmation.ask());
}

function getCustomerProfileImageUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return '';

  const trustedHosts = new Set([
    'lh3.googleusercontent.com',
    'lh4.googleusercontent.com',
    'lh5.googleusercontent.com',
    'lh6.googleusercontent.com',
    'graph.facebook.com',
    'platform-lookaside.fbsbx.com',
  ]);
  try {
    if (value.startsWith('uploads/profile/')) {
      const appRoot = new URL('../../../', window.location.href);
      const url = new URL(value, appRoot);
      const uploadPrefix = new URL('uploads/profile/', appRoot).pathname;
      const filename = url.pathname.startsWith(uploadPrefix)
        ? url.pathname.slice(uploadPrefix.length)
        : '';
      return url.origin === window.location.origin &&
        !url.search &&
        !url.hash &&
        /^[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(filename)
        ? url.href
        : '';
    }

    const url = new URL(value);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      trustedHosts.has(url.hostname.toLowerCase())
      ? url.href
      : '';
  } catch (error) {
    return '';
  }
}

window.resolveCustomerProfileImageUrl = getCustomerProfileImageUrl;

function renderCustomerSidebarAvatar(value, fallbackInitials) {
  const avatar = document.querySelector('.customer-account .customer-avatar');
  const image = avatar?.querySelector('.customer-avatar__image');
  const initials = avatar?.querySelector('.customer-avatar__initials');
  if (!image || !initials) return;

  initials.textContent = fallbackInitials || '';
  const imageUrl = getCustomerProfileImageUrl(value);
  if (!imageUrl) {
    image.hidden = true;
    image.removeAttribute('src');
    initials.hidden = false;
    return;
  }

  image.onerror = () => {
    image.hidden = true;
    initials.hidden = false;
  };
  image.src = imageUrl;
  image.hidden = false;
  initials.hidden = true;
}

const customerLinks = [
  ['dashboard', 'Dashboard', 'dashboard/dashboard.html'],
  ['reservations', 'My Reservations', 'reservations/reservations.html'],
  ['rooms', 'Explore Rooms', 'rooms/rooms.html'],
  ['favorites', 'Favorites', 'favorites/favorites.html'],
  ['messages', 'Messages', 'messages/messages.html'],
  ['profile', 'Profile', 'profile/profile.html'],
  ['settings', 'Settings', 'settings/settings.html'],
];
const customerIcons = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  reservations: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  rooms: '<path d="M3 20V9l9-6 9 6v11"/><path d="M7 20v-6h10v6M3 20h18"/>',
  favorites: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
  messages: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  settings: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M4.93 4.93l2.12 2.12m9.9 9.9 2.12 2.12M2 12h3m14 0h3M4.93 19.07l2.12-2.12m9.9-9.9 2.12-2.12"/>',
};

/* ── Build sidebar HTML with real user data ── */
function buildSidebar(user) {
  const sidebar    = document.querySelector('#customer-sidebar');
  if (!sidebar) return;
  const currentPage = sidebar.dataset.current;
  const shell = sidebar.closest('.customer-shell');

  sidebar.innerHTML = `
    <a class="customer-brand" href="../dashboard/dashboard.html">
      <img src="../../../assets/images/logo.png" alt="Trogon's Perch">
      <span>Trogon's Perch</span>
    </a>
    <button class="customer-sidebar-close" id="customer-menu-close" type="button" aria-label="Close customer navigation">&times;</button>

    <div class="customer-account">
      <span class="customer-avatar" aria-hidden="true">
        <img class="customer-avatar__image" alt="" hidden referrerpolicy="no-referrer">
        <span class="customer-avatar__initials">${escHtml(user.initials)}</span>
      </span>
      <span>
        <strong>${escHtml(user.name)}</strong>
        <small>● PERCH MEMBER</small>
      </span>
    </div>

    <nav class="customer-nav" id="customer-primary-navigation" aria-label="Customer navigation">
      ${customerLinks.map(([key, label, path]) => `
        <a class="customer-nav__link ${key === currentPage ? 'is-active' : ''}" href="../${path}"${key === currentPage ? ' aria-current="page"' : ''}>
          <svg class="customer-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${customerIcons[key]}</svg>
          <span>${label}</span>
        </a>
      `).join('')}
    </nav>

    <a class="customer-logout" href="#" id="btn-logout">
      <span>⇥</span>Logout
    </a>
  `;
  renderCustomerSidebarAvatar(user.profile_image_url, user.initials);

  const mobileHeader = document.createElement('div');
  mobileHeader.className = 'customer-mobile-header';
  mobileHeader.innerHTML = `
    <button class="customer-menu-toggle" id="customer-menu-toggle" type="button" aria-expanded="false" aria-controls="customer-primary-navigation" aria-label="Open customer navigation">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
    </button>
    <span class="customer-mobile-header__brand">Trogon's Perch</span>
  `;
  const backdrop = document.createElement('button');
  backdrop.className = 'customer-sidebar-backdrop';
  backdrop.type = 'button';
  backdrop.setAttribute('aria-label', 'Close customer navigation');
  backdrop.hidden = true;
  shell.insertBefore(mobileHeader, sidebar);
  sidebar.after(backdrop);

  const menuToggle = mobileHeader.querySelector('#customer-menu-toggle');
  const closeButton = sidebar.querySelector('#customer-menu-close');
  const customerNav = sidebar.querySelector('#customer-primary-navigation');
  const closeNavigation = () => {
    shell.classList.remove('is-navigation-open');
    sidebar.setAttribute('aria-hidden', 'true');
    sidebar.inert = true;
    backdrop.hidden = true;
    mobileHeader.inert = false;
    shell.querySelector('.customer-main').inert = false;
    document.documentElement.classList.remove('navigation-drawer-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open customer navigation');
  };
  menuToggle.addEventListener('click', () => {
    const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
    if (isOpen) closeNavigation();
    else {
      sidebar.removeAttribute('aria-hidden');
      sidebar.inert = false;
      shell.classList.add('is-navigation-open');
      backdrop.hidden = false;
      mobileHeader.inert = true;
      shell.querySelector('.customer-main').inert = true;
      document.documentElement.classList.add('navigation-drawer-open');
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.setAttribute('aria-label', 'Close customer navigation');
      closeButton.focus();
    }
  });
  closeButton.addEventListener('click', () => {
    closeNavigation();
    menuToggle.focus();
  });
  backdrop.addEventListener('click', () => {
    closeNavigation();
    menuToggle.focus();
  });
  customerNav.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) closeNavigation();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && shell.classList.contains('is-navigation-open')) {
      closeNavigation();
      menuToggle.focus();
    }
  });
  const mobileNavigation = window.matchMedia('(max-width: 992px)');
  const syncNavigationMode = () => {
    if (mobileNavigation.matches) {
      closeNavigation();
      return;
    }
    shell.classList.remove('is-navigation-open');
    sidebar.removeAttribute('aria-hidden');
    sidebar.inert = false;
    shell.querySelector('.customer-main').inert = false;
    mobileHeader.inert = false;
    backdrop.hidden = true;
    document.documentElement.classList.remove('navigation-drawer-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open customer navigation');
  };
  if (typeof mobileNavigation.addEventListener === 'function') {
    mobileNavigation.addEventListener('change', syncNavigationMode);
  } else {
    mobileNavigation.addListener(syncNavigationMode);
  }
  syncNavigationMode();

  // Logout handler
  document.getElementById('btn-logout')?.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      if (!await askCustomerLogoutConfirmation()) return;
    } catch (error) {
      console.error('[Customer Shell] Could not show logout confirmation:', error);
      window.alert('Could not open the logout confirmation. Please try again.');
      return;
    }
    try {
      await fetch(LOGOUT_API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
      });
    } catch (error) {
      console.error('[Customer Shell] Logout failed:', error);
    }
    sessionStorage.removeItem('tp_csrf_token');
    window.location.href = LOGIN_PAGE;
  });
  refreshCustomerMessageBadge();
}

async function refreshCustomerMessageBadge() {
  const link = document.querySelector('.customer-nav a[href="../messages/messages.html"]');
  if (!link) return;
  try {
    const response = await fetch('../../../backend/api/customer/messages.php?summary=1', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Unread messages could not be loaded.');
    const unreadCount = Number(result.unread_count) || 0;
    if (previousCustomerUnreadCount !== null && unreadCount > previousCustomerUnreadCount) {
      const newMessages = unreadCount - previousCustomerUnreadCount;
      window.TrogonsToast?.show({
        type: 'info',
        title: newMessages === 1 ? 'A new message from your host' : 'New messages from your host',
        message: newMessages === 1
          ? 'Your host sent an update about your stay.'
          : `You have ${newMessages} new messages about your stay.`,
        action: { label: 'Read message', href: '../messages/messages.html' },
      });
    }
    previousCustomerUnreadCount = unreadCount;
    link.querySelector('.message-unread-badge')?.remove();
    if (unreadCount > 0) {
      const badge = document.createElement('span');
      badge.className = 'message-unread-badge';
      badge.style.cssText = 'display:inline-flex;min-width:17px;height:17px;align-items:center;justify-content:center;margin-left:auto;padding:0 4px;border-radius:9px;color:#fff;background:#b94b3b;font-size:8px;font-weight:700;';
      badge.textContent = String(unreadCount);
      badge.setAttribute('aria-label', `${unreadCount} unread message(s)`);
      link.append(badge);
    }
  } catch (error) {
    console.error('[Customer Messages Badge]', error);
  }
}

window.addEventListener('customer-profile-updated', (event) => {
  const profile = event.detail;
  if (!profile) return;
  const name = document.querySelector('.customer-account strong');
  if (name && profile.name) name.textContent = profile.name;
  if (Object.prototype.hasOwnProperty.call(profile, 'profile_image_url')) {
    const initials = document.querySelector('.customer-account .customer-avatar__initials');
    renderCustomerSidebarAvatar(profile.profile_image_url, profile.initials || initials?.textContent);
  }
});

/* ── Inject user's name into dashboard heading ── */
function hydrateDashboard(user) {
  // Welcome heading
  const heading = document.querySelector('#dash-welcome');
  if (heading) {
    heading.textContent = `Welcome back, ${user.first_name}!`;
  }

  // Member since in metrics card
  const memberSinceEl = document.getElementById('stat-member-since');
  if (memberSinceEl) memberSinceEl.textContent = user.member_since;

  document.querySelectorAll('[data-user-email]').forEach((el) => {
    if (el instanceof HTMLInputElement) el.value = user.email;
  });

  // Update any element with data-user-* attributes
  document.querySelectorAll('[data-user-field]').forEach(el => {
    const field = el.dataset.userField;
    if (user[field] !== undefined) {
      el.textContent = user[field];
    }
  });
}

/* ── XSS-safe escape ── */
function escHtml(str) {
  const map = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;' };
  return String(str).replace(/[&<>"']/g, c => map[c]);
}

/* ══════════════════════════════════════════════════════════
   MAIN: Fetch session — guard & hydrate on every page
══════════════════════════════════════════════════════════ */
(async function init() {
  try {
    const res  = await fetch(SESSION_API, { credentials: 'include' });
    const data = await res.json();

    if (!data.success || data.user?.role !== 'guest') {
      // Not logged in — redirect to login
      window.location.href = LOGIN_PAGE;
      return;
    }

    const user = data.user;
    sessionStorage.setItem('tp_csrf_token', data.csrf_token);

    // Store in sessionStorage so other page scripts can read without extra fetch
    sessionStorage.setItem('tp_user', JSON.stringify(user));

    buildSidebar(user);
    hydrateDashboard(user);
    window.addEventListener('transaction-messages-updated', refreshCustomerMessageBadge);
    window.setInterval(refreshCustomerMessageBadge, 30000);

  } catch (err) {
    console.error('[Shell] Session check failed:', err);
    window.location.href = LOGIN_PAGE;
  }
})();

/* ── Favorite-card handlers ── */
document.querySelectorAll('[data-remove-favorite]').forEach((button) => {
  button.addEventListener('click', () => {
    button.closest('.favorite-card')?.remove();
    const count = document.querySelector('#favorite-count');
    if (count) count.textContent = `${document.querySelectorAll('.favorite-card').length} Saved Suites`;
  });
});
