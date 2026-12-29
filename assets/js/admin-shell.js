const adminLinks = [
  ['dashboard', 'Dashboard', 'dashboard/dashboard.html'],
  ['reservations', 'Reservations', 'reservations/reservations.html'],
  ['orders', 'Food Orders', 'orders/orders.html'],
  ['menu', 'Menu Catalog', 'menu/menu.html'],
  ['accommodations', 'Accommodations', 'accommodations/accommodations.html'],
  ['guests', 'Guests', 'guests/guests.html'],
  ['availability', 'Availability', 'availability/availability.html'],
  ['messages', 'Messages', 'messages/messages.html'],
  ['experiences', 'Experiences', 'experiences/experiences.html'],
  ['gallery', 'Gallery', 'gallery/gallery.html'],
  ['reports', 'Reports', 'reports/reports.html'],
  ['notifications', 'Notifications', 'notifications/notifications.html'],
  ['settings', 'Settings', 'settings/settings.html'],
  ['profile', 'Profile', 'profile/profile.html']
];
const adminIcons = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  reservations: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  orders: '<path d="M5 4h14l1 17H4L5 4Z"/><path d="M9 8a3 3 0 0 0 6 0"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="7" cy="6" r=".7" fill="currentColor"/><circle cx="7" cy="12" r=".7" fill="currentColor"/><circle cx="7" cy="18" r=".7" fill="currentColor"/>',
  accommodations: '<path d="M3 20V9l9-6 9 6v11"/><path d="M7 20v-6h10v6M3 20h18"/>',
  guests: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.5a3 3 0 0 1 0 5.8M18 14a5 5 0 0 1 3 5"/>',
  availability: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="m8 15 2 2 4-4"/>',
  messages: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
  experiences: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>',
  reports: '<path d="M4 20V10m8 10V4m8 16v-7"/>',
  notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  settings: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M4.93 4.93l2.12 2.12m9.9 9.9 2.12 2.12M2 12h3m14 0h3M4.93 19.07l2.12-2.12m9.9-9.9 2.12-2.12"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
};

const sidebar = document.querySelector('#admin-sidebar');
const ADMIN_SESSION_API = '../../../backend/api/auth/session.php';
const ADMIN_LOGOUT_API = '../../../backend/api/auth/logout.php';
const ADMIN_LOGIN_PAGE = '../../auth/login/login.html';
const ADMIN_NOTIFICATION_STATE_KEY = 'tp_admin_notification_state_v1';
const ADMIN_LOGOUT_CONFIRMATION_URL = new URL('logout-confirmation.js?v=20261207a', document.currentScript.src).href;
let adminLogoutConfirmationPromise = null;

function askAdminLogoutConfirmation() {
  if (window.TrogonsLogoutConfirmation) {
    return Promise.resolve(window.TrogonsLogoutConfirmation.ask());
  }
  if (!adminLogoutConfirmationPromise) {
    adminLogoutConfirmationPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = ADMIN_LOGOUT_CONFIRMATION_URL;
      script.onload = () => {
        if (window.TrogonsLogoutConfirmation) resolve(window.TrogonsLogoutConfirmation);
        else reject(new Error('The logout confirmation dialog could not be initialized.'));
      };
      script.onerror = () => reject(new Error('The logout confirmation dialog could not be loaded.'));
      document.head.append(script);
    });
  }
  return adminLogoutConfirmationPromise
    .catch((error) => {
      adminLogoutConfirmationPromise = null;
      throw error;
    })
    .then((confirmation) => confirmation.ask());
}

function adminEscapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  })[character]);
}

function trackedAdminNotifications(items) {
  return items.filter((item) =>
    ['reservation', 'food_order', 'food_order_payment'].includes(item.event_type)
  );
}

function adminNotificationKey(item) {
  return JSON.stringify([
    item.event_type,
    item.target_type,
    item.transaction_id,
    item.reference,
    item.created_at,
    item.title,
  ].map((value) => String(value ?? '')));
}

function readAdminNotificationState() {
  const saved = localStorage.getItem(ADMIN_NOTIFICATION_STATE_KEY);
  if (!saved) return { initialized: false, known: [], unread: [] };
  const state = JSON.parse(saved);
  if (!state || !Array.isArray(state.known) || !Array.isArray(state.unread)) {
    throw new Error('The saved notification count is invalid. Clear this site’s local storage and reload.');
  }
  return {
    initialized: state.initialized === true,
    known: state.known.filter((key) => typeof key === 'string'),
    unread: state.unread.filter((key) => typeof key === 'string'),
  };
}

function saveAdminNotificationState(state) {
  state.known = [...new Set(state.known)].slice(-500);
  state.unread = [...new Set(state.unread)].slice(-500);
  localStorage.setItem(ADMIN_NOTIFICATION_STATE_KEY, JSON.stringify(state));
}

function markAdminNotificationsRead(items) {
  const state = readAdminNotificationState();
  const keys = trackedAdminNotifications(items).map(adminNotificationKey);
  const readKeys = new Set(keys);
  state.known = [...state.known, ...keys];
  state.unread = state.unread.filter((key) => !readKeys.has(key));
  state.initialized = true;
  saveAdminNotificationState(state);
  window.dispatchEvent(new Event('admin-notifications-read'));
}

window.markAdminNotificationsRead = markAdminNotificationsRead;

async function initializeAdminShell() {
  if (!sidebar) return;
  try {
    const response = await fetch(ADMIN_SESSION_API, { credentials: 'same-origin' });
    const result = await response.json();
    if (response.status === 401 || !result.success || result.user?.role !== 'admin') {
      window.location.href = ADMIN_LOGIN_PAGE;
      return;
    }

    sessionStorage.setItem('tp_csrf_token', result.csrf_token);
    const user = result.user;
    const initials = user.initials || `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`;
    const currentPage = sidebar.dataset.current;
    const shell = sidebar.closest('.admin-shell');
    sidebar.innerHTML = `
      <a class="admin-brand" href="../dashboard/dashboard.html"><img src="../../../assets/images/logo.png" alt=""><span class="admin-brand__copy"><strong>Trogon's Perch</strong><small>ADMIN</small></span></a>
      <button class="admin-sidebar-close" id="admin-menu-close" type="button" aria-label="Close admin navigation">&times;</button>
      <nav class="admin-nav" id="admin-primary-navigation" aria-label="Admin navigation">${adminLinks.map(([key, label, path]) => `<a class="admin-nav__link ${key === currentPage ? 'is-active' : ''}" href="../${path}"${key === currentPage ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${adminIcons[key]}</svg><span>${label}</span></a>`).join('')}</nav>
      <a class="admin-logout" href="#" id="admin-logout"><span>⇥</span>Logout</a>
    `;
    const mobileHeader = document.createElement('div');
    mobileHeader.className = 'admin-mobile-header';
    mobileHeader.innerHTML = `
      <button class="admin-menu-toggle" id="admin-menu-toggle" type="button" aria-expanded="false" aria-controls="admin-primary-navigation" aria-label="Open admin navigation">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>
      <span class="admin-mobile-header__brand">Trogon's Perch</span>
    `;
    const backdrop = document.createElement('button');
    backdrop.className = 'admin-sidebar-backdrop';
    backdrop.type = 'button';
    backdrop.setAttribute('aria-label', 'Close admin navigation');
    backdrop.hidden = true;
    shell.insertBefore(mobileHeader, sidebar);
    sidebar.after(backdrop);

    const menuToggle = mobileHeader.querySelector('#admin-menu-toggle');
    const closeButton = sidebar.querySelector('#admin-menu-close');
    const adminNav = sidebar.querySelector('#admin-primary-navigation');
    const closeNavigation = () => {
      shell.classList.remove('is-navigation-open');
      sidebar.setAttribute('aria-hidden', 'true');
      sidebar.inert = true;
      backdrop.hidden = true;
      mobileHeader.inert = false;
      shell.querySelector('.admin-main').inert = false;
      document.documentElement.classList.remove('navigation-drawer-open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open admin navigation');
    };
    const openNavigation = () => {
      sidebar.removeAttribute('aria-hidden');
      sidebar.inert = false;
      shell.classList.add('is-navigation-open');
      backdrop.hidden = false;
      mobileHeader.inert = true;
      shell.querySelector('.admin-main').inert = true;
      document.documentElement.classList.add('navigation-drawer-open');
      menuToggle.setAttribute('aria-expanded', 'true');
      menuToggle.setAttribute('aria-label', 'Close admin navigation');
      closeButton.focus();
    };
    menuToggle.addEventListener('click', () => {
      const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
      if (isOpen) closeNavigation();
      else openNavigation();
    });
    closeButton.addEventListener('click', () => {
      closeNavigation();
      menuToggle.focus();
    });
    backdrop.addEventListener('click', () => {
      closeNavigation();
      menuToggle.focus();
    });
    adminNav.addEventListener('click', (event) => {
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
      shell.querySelector('.admin-main').inert = false;
      mobileHeader.inert = false;
      backdrop.hidden = true;
      document.documentElement.classList.remove('navigation-drawer-open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open admin navigation');
    };
    if (typeof mobileNavigation.addEventListener === 'function') {
      mobileNavigation.addEventListener('change', syncNavigationMode);
    } else {
      mobileNavigation.addListener(syncNavigationMode);
    }
    syncNavigationMode();
    refreshAdminMessageBadge();
    refreshAdminNotificationBadge();
    window.setInterval(() => {
      if (!document.hidden) void refreshAdminNotificationBadge();
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void refreshAdminNotificationBadge();
    });
    document.querySelectorAll('#admin-heading-user, .heading-user').forEach((element) => {
      element.textContent = user.name;
    });
    document.querySelector('#admin-logout')?.addEventListener('click', async (event) => {
      event.preventDefault();
      try {
        if (!await askAdminLogoutConfirmation()) return;
      } catch (error) {
        console.error('[Admin Shell] Could not show logout confirmation:', error);
        window.alert('Could not open the logout confirmation. Please try again.');
        return;
      }
      try {
        await fetch(ADMIN_LOGOUT_API, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'X-CSRF-Token': result.csrf_token },
        });
      } finally {
        sessionStorage.removeItem('tp_csrf_token');
        window.location.href = ADMIN_LOGIN_PAGE;
      }
    });
  } catch (error) {
    console.error('[Admin Shell] Session check failed:', error);
    const state = document.querySelector('#admin-dashboard-state, #admin-reservations-state');
    if (state) {
      state.textContent = 'Could not verify the admin session. Check the server/database connection and reload.';
      state.classList.add('is-error');
    }
  }
}

initializeAdminShell();

let adminNotificationBadgeLoading = false;

function renderAdminNotificationBadge() {
  const link = document.querySelector('.admin-nav__link[href="../notifications/notifications.html"]');
  if (!link) return;
  const badge = link.querySelector('.notification-unread-badge');
  let unreadCount = 0;
  try {
    unreadCount = readAdminNotificationState().unread.length;
  } catch (error) {
    console.error('[Admin Notifications Badge]', error);
    return;
  }
  if (unreadCount === 0) {
    badge?.remove();
    return;
  }
  const countBadge = badge || document.createElement('span');
  countBadge.className = 'notification-unread-badge';
  countBadge.style.cssText = 'display:inline-flex;min-width:19px;height:19px;align-items:center;justify-content:center;flex:0 0 auto;margin-left:auto;padding:0 5px;border-radius:10px;color:#fff;background:#b94b3b;font-size:10px;font-weight:700;line-height:1;overflow:visible;text-overflow:clip;white-space:nowrap;';
  countBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
  countBadge.setAttribute('aria-label', `${unreadCount} unread booking and food order notification(s)`);
  countBadge.title = `${unreadCount} unread booking and food order notification(s)`;
  if (!badge) link.append(countBadge);
}

function adminNotificationToastAction(item) {
  const adminPages = new URL('../../../pages/admin/', window.location.href);
  if (item.target_type === 'reservation') {
    const url = new URL('reservations/detail.html', adminPages);
    url.searchParams.set('reference', item.reference || '');
    return { label: 'View reservation', href: url.href };
  }
  if (item.target_type === 'menu_order') {
    const url = new URL('orders/orders.html', adminPages);
    url.searchParams.set('reference', item.reference || '');
    return { label: 'View food order', href: url.href };
  }
  return { label: 'Open notifications', href: new URL('notifications/notifications.html', adminPages).href };
}

async function refreshAdminNotificationBadge() {
  const link = document.querySelector('.admin-nav__link[href="../notifications/notifications.html"]');
  if (!link || adminNotificationBadgeLoading) return;
  adminNotificationBadgeLoading = true;
  try {
    const response = await fetch('../../../backend/api/admin/notifications.php', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.notifications)) {
      throw new Error(result.message || 'Booking and food notification count could not be loaded.');
    }

    const items = trackedAdminNotifications(result.notifications);
    const keys = items.map(adminNotificationKey);
    const state = readAdminNotificationState();
    const newItems = [];
    if (!state.initialized) {
      state.known = keys;
      state.unread = keys;
      state.initialized = true;
    } else {
      const known = new Set(state.known);
      const unread = new Set(state.unread);
      keys.forEach((key, index) => {
        if (!known.has(key)) {
          unread.add(key);
          newItems.push(items[index]);
        }
        known.add(key);
      });
      state.known = [...known];
      state.unread = [...unread];
    }
    saveAdminNotificationState(state);
    renderAdminNotificationBadge();
    newItems.slice(0, 3).reverse().forEach((item) => {
      window.TrogonsToast?.show({
        type: item.event_type === 'food_order_payment' ? 'success' : 'info',
        title: item.title,
        message: item.description,
        action: adminNotificationToastAction(item),
      });
    });
  } catch (error) {
    console.error('[Admin Notifications Badge]', error);
  } finally {
    adminNotificationBadgeLoading = false;
  }
}

window.addEventListener('admin-notifications-read', renderAdminNotificationBadge);
window.addEventListener('storage', (event) => {
  if (event.key === ADMIN_NOTIFICATION_STATE_KEY) renderAdminNotificationBadge();
});

let previousAdminUnreadMessageCount = null;

async function refreshAdminMessageBadge() {
  const link = document.querySelector('.admin-nav__link[href="../messages/messages.html"]');
  if (!link) return;
  try {
    const response = await fetch('../../../backend/api/admin/messages.php?summary=1', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Unread messages could not be loaded.');
    const unreadCount = Number(result.unread_count) || 0;
    if (previousAdminUnreadMessageCount !== null && unreadCount > previousAdminUnreadMessageCount) {
      const newMessages = unreadCount - previousAdminUnreadMessageCount;
      window.TrogonsToast?.show({
        type: 'info',
        title: newMessages === 1 ? 'A new guest message' : 'New guest messages',
        message: newMessages === 1
          ? 'A guest sent a message that needs your attention.'
          : `${newMessages} new guest messages need your attention.`,
        action: { label: 'Open messages', href: new URL('../../../pages/admin/messages/messages.html', window.location.href).href },
      });
    }
    previousAdminUnreadMessageCount = unreadCount;
    link.querySelector('.message-unread-badge')?.remove();
    if (unreadCount > 0) {
      const badge = document.createElement('span');
      badge.className = 'message-unread-badge';
      badge.style.cssText = 'display:inline-flex;min-width:18px;height:18px;align-items:center;justify-content:center;margin-left:auto;padding:0 4px;border-radius:9px;color:#fff;background:#b94b3b;font-size:9px;font-weight:700;';
      badge.textContent = String(unreadCount);
      badge.setAttribute('aria-label', `${unreadCount} unread message(s)`);
      link.append(badge);
    }
  } catch (error) {
    console.error('[Admin Messages Badge]', error);
  }
}

window.addEventListener('transaction-messages-updated', refreshAdminMessageBadge);
window.setInterval(refreshAdminMessageBadge, 30000);

document.querySelectorAll('[data-gallery-filter]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-gallery-filter]').forEach((item) => item.classList.remove('is-selected'));
    button.classList.add('is-selected');
    document.querySelectorAll('[data-gallery-category]').forEach((card) => {
      card.hidden = button.dataset.galleryFilter !== 'all' && card.dataset.galleryCategory !== button.dataset.galleryFilter;
    });
  });
});

document.querySelectorAll('[data-filter-table]').forEach((input) => {
  input.addEventListener('input', () => {
    document.querySelectorAll(input.dataset.filterTable).forEach((row) => {
      row.hidden = !row.textContent.toLowerCase().includes(input.value.toLowerCase());
    });
  });
});

document.querySelectorAll('[data-open-booking]').forEach((button) => {
  button.addEventListener('click', () => { window.location.href = 'detail.html'; });
});
