(() => {
  const returnToKey = 'tp_booking_return_to';
  const sessionUrl = 'backend/api/auth/session.php';
  const loginUrl = 'pages/auth/login/login.html';

  function getAppPath(path) {
    const marker = '/pages/';
    const markerIndex = window.location.pathname.lastIndexOf(marker);
    if (markerIndex !== -1) {
      return window.location.pathname.slice(0, markerIndex + 1) + path;
    }

    return new URL(path, window.location.origin + '/').pathname;
  }

  function storeReturnPath() {
    sessionStorage.setItem(
      returnToKey,
      window.location.pathname + window.location.search + window.location.hash
    );
  }

  async function requireGuestAccount() {
    const response = await fetch(getAppPath(sessionUrl), {
      credentials: 'same-origin',
      cache: 'no-store',
    });

    if (response.status === 401) {
      storeReturnPath();
      window.location.replace(getAppPath(loginUrl));
      return false;
    }
    if (!response.ok) {
      throw new Error('Could not verify the account session.');
    }

    const result = await response.json();
    if (!result.success || !result.user || result.user.role !== 'guest') {
      storeReturnPath();
      window.location.replace(getAppPath(loginUrl));
      return false;
    }

    window.bookingCsrfToken = result.csrf_token || '';
    window.bookingUser = result.user;
    return true;
  }

  window.requireBookingGuest = requireGuestAccount;

  document.addEventListener('DOMContentLoaded', () => {
    if (document.body.dataset.bookingAuthRequired !== 'true') return;

    requireGuestAccount().catch((error) => {
      console.error('[Booking account check]', error);
      document.body.replaceChildren();
      const message = document.createElement('main');
      message.setAttribute('role', 'alert');
      message.style.cssText = 'max-width:40rem;margin:10vh auto;padding:2rem;font:16px sans-serif;';
      const heading = document.createElement('h1');
      heading.textContent = 'Unable to verify your account';
      const detail = document.createElement('p');
      detail.textContent = 'Please check your connection and reload this page before continuing.';
      message.append(heading, detail);
      document.body.append(message);
    });
  });
})();
