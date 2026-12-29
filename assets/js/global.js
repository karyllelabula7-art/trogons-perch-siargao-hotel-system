/* ============================================================
   TROGON'S PERCH — GLOBAL JAVASCRIPT
   Handles: navbar scroll, mobile menu, scroll reveal, modals,
            and the live session-aware nav user avatar button
   ============================================================ */

const NAV_LOGOUT_CONFIRMATION_URL = new URL('logout-confirmation.js?v=20261207a', document.currentScript.src).href;
let navLogoutConfirmationPromise = null;

function askNavLogoutConfirmation() {
  if (window.TrogonsLogoutConfirmation) {
    return Promise.resolve(window.TrogonsLogoutConfirmation.ask());
  }
  if (!navLogoutConfirmationPromise) {
    navLogoutConfirmationPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = NAV_LOGOUT_CONFIRMATION_URL;
      script.onload = () => {
        if (window.TrogonsLogoutConfirmation) resolve(window.TrogonsLogoutConfirmation);
        else reject(new Error('The logout confirmation dialog could not be initialized.'));
      };
      script.onerror = () => reject(new Error('The logout confirmation dialog could not be loaded.'));
      document.head.append(script);
    });
  }
  return navLogoutConfirmationPromise
    .catch((error) => {
      navLogoutConfirmationPromise = null;
      throw error;
    })
    .then((confirmation) => confirmation.ask());
}

document.addEventListener('DOMContentLoaded', () => {
  const mobileNavigation = ensureMobileNavigation();

  /* ── Navbar Scroll Handler ── */
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    const handleScroll = () => {
      if (window.scrollY > 40) {
        navbar.classList.remove('is-transparent');
        navbar.classList.add('is-solid');
      } else {
        if (navbar.dataset.transparent === 'true') {
          navbar.classList.add('is-transparent');
          navbar.classList.remove('is-solid');
        } else {
          navbar.classList.remove('is-transparent');
          navbar.classList.add('is-solid');
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
  }

  initOrderCart();

  /* ── Mobile Menu Toggle ── */
  if (mobileNavigation) {
    const { hamburger, mobileMenu } = mobileNavigation;
    const closeMenu = () => {
      hamburger.classList.remove('is-open');
      hamburger.setAttribute('aria-expanded', 'false');
      hamburger.setAttribute('aria-label', 'Open navigation menu');
      mobileMenu.classList.remove('is-open');
      document.body.style.overflow = '';
    };

    hamburger.addEventListener('click', () => {
      const isOpen = !hamburger.classList.contains('is-open');
      hamburger.classList.toggle('is-open', isOpen);
      hamburger.setAttribute('aria-expanded', String(isOpen));
      hamburger.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
      mobileMenu.classList.toggle('is-open', isOpen);
      document.body.style.overflow = isOpen ? 'hidden' : '';
    });

    mobileMenu.addEventListener('click', event => {
      if (event.target.closest('a')) closeMenu();
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && hamburger.classList.contains('is-open')) closeMenu();
    });
  }

  /* ── Scroll Reveal Observer ── */
  const reveals = document.querySelectorAll('.reveal');
  if (reveals.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    reveals.forEach(el => observer.observe(el));
  }

  /* ── Generic Modal Triggers ── */
  document.querySelectorAll('[data-modal-target]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = btn.getAttribute('data-modal-target');
      const modal = document.getElementById(targetId);
      if (modal) {
        modal.classList.add('is-active');
        document.body.style.overflow = 'hidden';
      }
    });
  });

  document.querySelectorAll('.modal-close, .modal-backdrop').forEach(el => {
    el.addEventListener('click', () => {
      const modal = el.closest('.modal');
      if (modal) {
        modal.classList.remove('is-active');
        document.body.style.overflow = '';
      }
    });
  });

  /* ══════════════════════════════════════════════════════════
     NAV USER AVATAR — Session-aware, injected on every page
  ══════════════════════════════════════════════════════════ */
  initNavUserButton();
});

function ensureMobileNavigation() {
  const navbar = document.querySelector('.navbar');
  const inner = navbar?.querySelector('.navbar-inner');
  const desktopLinks = navbar?.querySelector('.navbar-links');
  if (!navbar || !inner || !desktopLinks) return null;

  let hamburger = inner.querySelector('.navbar-hamburger');
  if (!hamburger) {
    hamburger = document.createElement('button');
    hamburger.className = 'navbar-hamburger';
    hamburger.setAttribute('aria-label', 'Open navigation menu');
    hamburger.innerHTML = '<span class="hamburger-line"></span><span class="hamburger-line"></span><span class="hamburger-line"></span>';
    inner.append(hamburger);
  } else if (hamburger.tagName !== 'BUTTON') {
    const button = document.createElement('button');
    button.className = hamburger.className;
    button.innerHTML = hamburger.innerHTML;
    button.setAttribute('aria-label', 'Open navigation menu');
    hamburger.replaceWith(button);
    hamburger = button;
  }
  hamburger.type = 'button';

  let mobileMenu = document.querySelector('.navbar-mobile-menu');
  if (!mobileMenu) {
    mobileMenu = document.createElement('div');
    mobileMenu.className = 'navbar-mobile-menu';
    desktopLinks.querySelectorAll('a[href]').forEach(sourceLink => {
      const link = document.createElement('a');
      link.className = `mobile-nav-link${sourceLink.classList.contains('is-active') ? ' is-active' : ''}`;
      link.href = sourceLink.getAttribute('href');
      link.textContent = sourceLink.textContent.trim();
      if (sourceLink.classList.contains('is-active')) link.setAttribute('aria-current', 'page');
      mobileMenu.append(link);
    });

    const actions = inner.querySelector('.navbar-actions');
    const actionLinks = actions ? Array.from(actions.querySelectorAll('a[href]')) : [];
    if (actionLinks.length) {
      const divider = document.createElement('div');
      divider.className = 'mobile-nav-divider';
      const actionGroup = document.createElement('div');
      actionGroup.className = 'mobile-nav-actions';
      actionLinks.forEach(sourceLink => {
        const link = sourceLink.cloneNode(true);
        link.className = sourceLink.classList.contains('btn-nav-book')
          ? 'btn btn-primary'
          : 'btn btn-outline';
        actionGroup.append(link);
      });
      mobileMenu.append(divider, actionGroup);
    }

    navbar.after(mobileMenu);
  }

  if (!mobileMenu.id) mobileMenu.id = 'navbar-mobile-menu';
  hamburger.setAttribute('aria-controls', mobileMenu.id);
  hamburger.setAttribute('aria-expanded', 'false');
  if (!hamburger.hasAttribute('aria-label')) hamburger.setAttribute('aria-label', 'Open navigation menu');
  mobileMenu.setAttribute('role', 'navigation');
  mobileMenu.setAttribute('aria-label', 'Mobile navigation');
  mobileMenu.querySelectorAll('.mobile-nav-link.is-active').forEach(link => {
    link.setAttribute('aria-current', 'page');
  });
  return { hamburger, mobileMenu };
}

function initOrderCart() {
  const navbarInner = document.querySelector('.navbar-inner');
  if (!navbarInner) return;

  const reservationReference = new URLSearchParams(window.location.search)
    .get('reservation_reference')?.trim() || '';
  const safeReservationReference = /^[A-Za-z0-9-]{1,32}$/.test(reservationReference)
    ? reservationReference
    : 'invalid';
  const reservationContextRequired = reservationReference !== '';
  const storageKey = reservationContextRequired
    ? `trogons-perch-order-cart-booking-${safeReservationReference}`
    : 'trogons-perch-order-cart';
  let reservationContextVerified = !reservationContextRequired;
  let reservationContextMessage = '';
  const bookingContextBanner = document.getElementById('menu-booking-order-context');
  const bookingContextDetails = document.getElementById('menu-booking-order-context-details');
  const state = {
    items: [],
    note: '',
    fulfillment_type: 'resort',
    delivery_address: '',
    delivery_zone: 'resort',
    payment_method: 'cash_on_delivery',
  };
  const button = document.createElement('button');
  button.className = 'navbar-cart-button';
  button.id = 'menu-order-toggle';
  button.type = 'button';
  button.setAttribute('aria-label', 'Open your order cart, 0 items');
  button.setAttribute('aria-controls', 'menu-order-dialog');
  button.setAttribute('aria-haspopup', 'dialog');
  button.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6" />
      <circle cx="10" cy="20" r="1" />
      <circle cx="18" cy="20" r="1" />
    </svg>
    <span class="navbar-cart-count" id="menu-order-count" aria-live="polite">0</span>
  `;
  const hamburger = navbarInner.querySelector('.navbar-hamburger');
  navbarInner.insertBefore(button, hamburger || null);

  const dialog = document.createElement('dialog');
  dialog.className = 'menu-order-dialog';
  dialog.id = 'menu-order-dialog';
  dialog.setAttribute('aria-labelledby', 'menu-order-title');
  dialog.innerHTML = `
    <header class="menu-order-dialog__header">
      <div>
        <span class="section-eyebrow">Trogon's Perch</span>
        <h2 id="menu-order-title">Your order</h2>
      </div>
      <button class="menu-order-close" type="button" data-close-order aria-label="Close order">×</button>
    </header>
    <div class="menu-order-dialog__content">
      <div class="menu-order-reservation" id="menu-order-reservation" hidden>
        <strong>Room booking</strong>
        <p id="menu-order-reservation-details"></p>
      </div>
      <ul class="menu-order-items" id="menu-order-items"></ul>
      <p class="menu-order-estimate" id="menu-order-estimate" role="status" aria-live="polite"></p>
      <label class="menu-order-field-label" for="menu-order-fulfillment">Order fulfillment</label>
      <select class="menu-order-field" id="menu-order-fulfillment">
        <option value="resort">Deliver to resort room / table</option>
        <option value="delivery">Deliver to an address</option>
      </select>
      <div id="menu-order-delivery-fields" hidden>
        <label class="menu-order-field-label" for="menu-order-address">Exact delivery address</label>
        <input
          class="menu-order-field"
          id="menu-order-address"
          type="text"
          maxlength="500"
          autocomplete="street-address"
          placeholder="House/unit, street, barangay, municipality, landmark"
          aria-describedby="menu-order-address-help"
          required />
        <p class="menu-order-disclaimer" id="menu-order-address-help">
          Type your full address manually. The area below is only for a rough fee estimate; staff will confirm the actual delivery fee.
        </p>
        <label class="menu-order-field-label" for="menu-order-zone">Nearest delivery area (fee estimate only)</label>
        <select class="menu-order-field" id="menu-order-zone" required></select>
      </div>
      <label class="menu-order-field-label" for="menu-order-payment">Payment method</label>
      <select class="menu-order-field" id="menu-order-payment">
        <option value="cash_on_delivery">Cash on delivery</option>
        <option value="gcash">GCash</option>
        <option value="card">Credit or debit card</option>
      </select>
      <p class="menu-order-payment-help" id="menu-order-payment-help" role="status" aria-live="polite"></p>
      <label class="menu-order-note-label" for="menu-order-note">Name, room/table number, or special requests</label>
      <textarea class="menu-order-note" id="menu-order-note" rows="3" maxlength="1000" placeholder="Add your details or let us know your preferred options"></textarea>
      <p class="menu-order-disclaimer" id="menu-order-fee-disclaimer">Sign in with a guest account to order. Delivery fees are estimates and may be confirmed by staff. Current food-order charges are shown in the total before checkout.</p>
      <p class="menu-order-status" id="menu-order-status" role="status" aria-live="polite"></p>
      <a class="menu-order-login" id="menu-order-login" hidden>Sign in to submit your order</a>
    </div>
    <footer class="menu-order-dialog__actions">
      <button class="menu-order-clear" id="menu-order-clear" type="button">Clear order</button>
      <button class="menu-order-checkout" id="menu-order-checkout" type="button">Continue to secure payment</button>
    </footer>
  `;
  document.body.append(dialog);

  const itemsList = dialog.querySelector('#menu-order-items');
  const count = button.querySelector('#menu-order-count');
  const note = dialog.querySelector('#menu-order-note');
  const fulfillment = dialog.querySelector('#menu-order-fulfillment');
  const deliveryFields = dialog.querySelector('#menu-order-delivery-fields');
  const deliveryAddress = dialog.querySelector('#menu-order-address');
  const deliveryZone = dialog.querySelector('#menu-order-zone');
  const paymentMethod = dialog.querySelector('#menu-order-payment');
  const paymentHelp = dialog.querySelector('#menu-order-payment-help');
  const estimate = dialog.querySelector('#menu-order-estimate');
  const checkout = dialog.querySelector('#menu-order-checkout');
  const loginLink = dialog.querySelector('#menu-order-login');
  const feeDisclaimer = dialog.querySelector('#menu-order-fee-disclaimer');
  const dialogReservationContext = dialog.querySelector('#menu-order-reservation');
  const dialogReservationDetails = dialog.querySelector('#menu-order-reservation-details');
  const orderStateKey = `${storageKey}-submitted`;
  const status = dialog.querySelector('#menu-order-status');
  const signInUrl = '../'.repeat(getAppDepth()) + 'pages/auth/login/login.html';
  const rememberOrderReturn = () => {
    sessionStorage.setItem(
      'tp_booking_return_to',
      `${window.location.pathname}${window.location.search}#order-cart`
    );
  };

  const persist = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch (error) {
      console.error('Unable to save the menu order in this browser.', error);
      status.textContent = 'Your order could not be saved in this browser.';
    }
  };

  let submittedOrder = null;
  let submitting = false;
  let checkoutToastId = null;
  let systemSettings = null;
  let deliveryZones = [];
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });

  const priceInPesos = (displayPrice) => {
    const match = typeof displayPrice === 'string'
      ? displayPrice.match(/^(?:PHP\s*|₱)\s*([0-9,]+)$/u)
      : null;
    return match ? Number(match[1].replace(/,/g, '')) : null;
  };
  const selectedZone = () => deliveryZones.find((zone) => zone.code === state.delivery_zone);
  const cartFingerprint = () => JSON.stringify({
    items: state.items,
    note: state.note.trim(),
    fulfillment_type: state.fulfillment_type,
    delivery_address: state.delivery_address.trim(),
    delivery_zone: state.delivery_zone,
    payment_method: state.payment_method,
    reservation_reference: reservationReference,
  });
  const paymentMethodIsAvailable = () => state.payment_method === 'cash_on_delivery' ||
    (state.payment_method === 'gcash' && systemSettings?.gcash_enabled) ||
    (state.payment_method === 'card' && systemSettings?.card_enabled);
  const checkoutIsValid = () => Boolean(systemSettings) &&
    (paymentMethodIsAvailable() || Boolean(submittedOrder)) &&
    (!reservationContextRequired || reservationContextVerified) &&
    state.items.length > 0 &&
    state.items.every((item) => priceInPesos(item.price) > 0) &&
    (state.fulfillment_type !== 'delivery' ||
      (state.delivery_address.trim() !== '' && selectedZone()?.fee_pesos !== null && selectedZone()));

  const render = () => {
    const quantity = state.items.reduce((sum, item) => sum + item.quantity, 0);
    count.textContent = String(quantity);
    button.setAttribute('aria-label', `Open your order cart, ${quantity} ${quantity === 1 ? 'item' : 'items'}`);
    itemsList.replaceChildren();

    if (state.items.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'menu-order-empty';
      empty.textContent = 'Your order is empty. Add something from the menu to get started.';
      itemsList.append(empty);
    }

    state.items.forEach(item => {
      const row = document.createElement('li');
      row.className = 'menu-order-item';
      const details = document.createElement('div');
      details.className = 'menu-order-item__details';
      [
        ['strong', 'menu-order-item__name', item.name],
        ['span', 'menu-order-item__category', `${item.category}${item.option ? ` · ${item.option}` : ''}`],
        ['span', 'menu-order-item__price', `${item.price} each`]
      ].forEach(([tagName, className, value]) => {
        const element = document.createElement(tagName);
        element.className = className;
        element.textContent = value;
        details.append(element);
      });

      const controls = document.createElement('div');
      controls.className = 'menu-order-item__controls';
      [
        ['decrease', '−', `Remove one ${item.name}`],
        ['increase', '+', `Add one ${item.name}`]
      ].forEach(([action, label, ariaLabel]) => {
        const control = document.createElement('button');
        control.className = 'menu-order-quantity-button';
        control.type = 'button';
        control.dataset.cartAction = action;
        control.dataset.cartItem = item.id;
        control.setAttribute('aria-label', ariaLabel);
        control.textContent = label;
        controls.append(control);
        if (action === 'decrease') {
          const itemQuantity = document.createElement('span');
          itemQuantity.className = 'menu-order-item__quantity';
          itemQuantity.textContent = String(item.quantity);
          controls.append(itemQuantity);
        }
      });
      const removeButton = document.createElement('button');
      removeButton.className = 'menu-order-remove';
      removeButton.type = 'button';
      removeButton.dataset.cartAction = 'remove';
      removeButton.dataset.cartItem = item.id;
      removeButton.textContent = 'Remove';
      controls.append(removeButton);

      row.append(details, controls);
      itemsList.append(row);
    });

    const subtotal = state.items.reduce((sum, item) =>
      sum + (priceInPesos(item.price) || 0) * item.quantity, 0);
    const vat = systemSettings
      ? Math.round(subtotal * systemSettings.food_vat_percent / 100)
      : 0;
    const serviceCharge = systemSettings
      ? Math.round(subtotal * systemSettings.food_service_percent / 100)
      : 0;
    const zone = state.fulfillment_type === 'resort'
      ? deliveryZones.find((entry) => entry.code === 'resort')
      : selectedZone();
    const deliveryFee = zone?.fee_pesos;
    estimate.textContent = !systemSettings
      ? 'Loading the current food charges and payment options…'
      : deliveryFee === null
        ? 'This delivery address needs a staff-confirmed fee before checkout.'
        : `Food subtotal ${money.format(subtotal)} + VAT ${money.format(vat)} + service charge ${money.format(serviceCharge)} + estimated delivery ${money.format(deliveryFee || 0)} = estimated total ${money.format(subtotal + vat + serviceCharge + (deliveryFee || 0))}`;

    const paymentInstructions = {
      cash_on_delivery: 'Pay cash when your order is delivered. The resort will confirm your order.',
      gcash: `Continue to ${systemSettings?.payment_provider === 'xendit' ? 'Xendit' : 'PayMongo'}'s secure GCash checkout to complete payment.`,
      card: `Next, ${systemSettings?.payment_provider === 'xendit' ? 'Xendit' : 'PayMongo'}'s secure checkout will open for your credit or debit card. Enter card details only there; Trogon's Perch does not receive or store your card number.`,
    };
    paymentHelp.textContent = paymentInstructions[state.payment_method];
    fulfillment.disabled = reservationContextRequired;
    deliveryFields.hidden = reservationContextRequired || state.fulfillment_type !== 'delivery';
    if (systemSettings && feeDisclaimer) {
      feeDisclaimer.textContent = `Menu prices exclude ${systemSettings.food_vat_percent}% VAT and ${systemSettings.food_service_percent}% service charge.`;
    }

    const fingerprint = cartFingerprint();
    if (submittedOrder && submittedOrder.fingerprint !== fingerprint) {
      submittedOrder = null;
      sessionStorage.removeItem(orderStateKey);
    }
    const checkoutLabels = {
      cash_on_delivery: 'Place cash order',
      gcash: 'Continue to secure GCash checkout',
      card: 'Continue to secure card checkout',
    };
    checkout.textContent = submittedOrder
      ? `${checkoutLabels[state.payment_method]} · ${submittedOrder.reference}`
      : checkoutLabels[state.payment_method];
    checkout.dataset.orderSaved = String(Boolean(submittedOrder));
    const canCheckout = checkoutIsValid();
    checkout.setAttribute('aria-disabled', String(!canCheckout));
    checkout.tabIndex = canCheckout ? 0 : -1;
  };

  const load = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{"items":[],"note":""}');
      state.items = Array.isArray(saved.items)
        ? saved.items.filter(item =>
          item && typeof item.id === 'string' && typeof item.name === 'string' &&
          typeof item.price === 'string' && typeof item.category === 'string' &&
          Number.isInteger(item.quantity) && item.quantity > 0
        )
        : [];
      state.note = typeof saved.note === 'string' ? saved.note : '';
      state.fulfillment_type = !reservationContextRequired && ['resort', 'delivery'].includes(saved.fulfillment_type)
        ? saved.fulfillment_type
        : 'resort';
      state.delivery_address = typeof saved.delivery_address === 'string' ? saved.delivery_address : '';
      state.delivery_zone = typeof saved.delivery_zone === 'string' ? saved.delivery_zone : 'resort';
      state.payment_method = ['gcash', 'card', 'cash_on_delivery'].includes(saved.payment_method)
        ? saved.payment_method
        : 'cash_on_delivery';
      note.value = state.note;
      fulfillment.value = state.fulfillment_type;
      fulfillment.disabled = reservationContextRequired;
      deliveryFields.hidden = reservationContextRequired || state.fulfillment_type !== 'delivery';
      deliveryAddress.value = state.delivery_address;
      paymentMethod.value = state.payment_method;
      const savedOrder = JSON.parse(sessionStorage.getItem(orderStateKey) || 'null');
      submittedOrder = savedOrder && typeof savedOrder.reference === 'string' &&
        typeof savedOrder.fingerprint === 'string'
        ? savedOrder
        : null;
    } catch (error) {
      console.error('Unable to read the saved menu order from this browser.', error);
      status.textContent = 'Your saved order could not be loaded.';
      state.items = [];
      state.note = '';
    }
    render();
  };

  const update = () => {
    render();
    persist();
    window.dispatchEvent(new Event('trogons-order-cart-updated'));
  };

  const loadDeliveryOptions = async () => {
    const apiBase = '../'.repeat(getAppDepth()) + 'backend/api/';
    const response = await fetch(apiBase + 'public/menu-order-options.php', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.delivery_zones)) {
      throw new Error(result.message || 'Delivery options could not be loaded.');
    }
    deliveryZones = result.delivery_zones;
    deliveryZone.replaceChildren(...deliveryZones.map((zone) => {
      const option = document.createElement('option');
      option.value = zone.code;
      const feeText = zone.fee_pesos === null
        ? 'fee confirmed by staff'
        : zone.estimated
          ? `estimated ${money.format(zone.fee_pesos)}`
          : 'no delivery fee';
      option.textContent = `${zone.label} · ${feeText}`;
      return option;
    }));
    if (!deliveryZones.some((zone) => zone.code === state.delivery_zone)) {
      state.delivery_zone = 'resort';
    }
    deliveryZone.value = state.delivery_zone;
    deliveryFields.hidden = state.fulfillment_type !== 'delivery';
    render();
    persist();
  };

  const loadSystemSettings = async () => {
    const apiBase = '../'.repeat(getAppDepth()) + 'backend/api/';
    const response = await fetch(apiBase + 'public/system-settings.php', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    const settings = result.settings;
    if (!response.ok || !result.success || !settings ||
        !Number.isFinite(settings.food_vat_percent) ||
        !Number.isFinite(settings.food_service_percent) ||
        typeof settings.gcash_enabled !== 'boolean' ||
        typeof settings.card_enabled !== 'boolean' ||
        typeof settings.online_payments_ready !== 'boolean') {
      throw new Error(result.message || 'Food charges and payment options could not be loaded.');
    }
    systemSettings = settings;
    paymentMethod.querySelectorAll('option').forEach((option) => {
      if (option.value === 'gcash') {
        option.disabled = !settings.gcash_enabled || !settings.online_payments_ready;
        option.textContent = option.disabled ? 'GCash (unavailable)' : 'GCash';
      } else if (option.value === 'card') {
        option.disabled = !settings.card_enabled || !settings.online_payments_ready;
        option.textContent = option.disabled ? 'Credit or debit card (unavailable)' : 'Credit or debit card';
      }
    });
    if (!paymentMethodIsAvailable() && !submittedOrder) {
      state.payment_method = 'cash_on_delivery';
      paymentMethod.value = state.payment_method;
    }
    update();
  };

  const loadReservationContext = async () => {
    if (!reservationContextRequired) return;
    const apiBase = '../'.repeat(getAppDepth()) + 'backend/api/';
    if (bookingContextBanner) bookingContextBanner.hidden = false;
    dialogReservationContext.hidden = false;

    const updateContextMessage = (message) => {
      reservationContextMessage = message;
      if (bookingContextDetails) bookingContextDetails.textContent = message;
      dialogReservationDetails.textContent = message;
      render();
    };

    updateContextMessage('Checking your room booking…');
    const response = await fetch(
      `${apiBase}customer/bookings.php?reference=${encodeURIComponent(reservationReference)}`,
      { credentials: 'same-origin', cache: 'no-store' }
    );
    if (response.status === 401) {
      updateContextMessage('Sign in with the account that owns this room booking to place food orders for it.');
      loginLink.href = signInUrl;
      loginLink.textContent = 'Sign in to verify this booking';
      loginLink.hidden = false;
      return;
    }
    const result = await response.json();
    if (!response.ok || !result.success || !result.reservation) {
      throw new Error(result.message || 'This room booking could not be verified.');
    }
    const reservation = result.reservation;
    if (reservation.booking_reference !== reservationReference ||
        !['pending_confirmation', 'confirmed', 'checked_in'].includes(reservation.status)) {
      updateContextMessage('This room booking cannot accept linked food orders in its current status.');
      return;
    }

    reservationContextVerified = true;
    loginLink.hidden = true;
    const approvalNote = reservation.status === 'pending_confirmation'
      ? ' The room request is awaiting approval; your food order will be linked to it.'
      : '';
    updateContextMessage(
      `${reservation.room_name_snapshot}${reservation.unit_code_snapshot ? ` · ${reservation.unit_code_snapshot}` : ''} · ${reservation.booking_reference}.${approvalNote} Food checkout and payment are separate.`
    );
  };

  fulfillment.addEventListener('change', () => {
    state.fulfillment_type = fulfillment.value;
    if (state.fulfillment_type === 'delivery' && state.delivery_zone === 'resort') {
      state.delivery_zone = 'general_luna';
      deliveryZone.value = state.delivery_zone;
    }
    deliveryFields.hidden = state.fulfillment_type !== 'delivery';
    status.textContent = '';
    update();
  });
  deliveryAddress.addEventListener('input', () => {
    state.delivery_address = deliveryAddress.value;
    update();
  });
  deliveryZone.addEventListener('change', () => {
    state.delivery_zone = deliveryZone.value;
    status.textContent = '';
    update();
  });
  paymentMethod.addEventListener('change', () => {
    state.payment_method = paymentMethod.value;
    status.textContent = '';
    update();
  });

  checkout.addEventListener('click', async (event) => {
    event.preventDefault();
    if (checkout.getAttribute('aria-disabled') === 'true') {
      status.textContent = state.items.length === 0
        ? 'Add menu items before submitting your order.'
        : !systemSettings
          ? 'Current charges could not be loaded. Refresh the menu before placing your order.'
          : reservationContextRequired && !reservationContextVerified
            ? reservationContextMessage || 'Verify your room booking before placing a linked food order.'
          : !paymentMethodIsAvailable() && !submittedOrder
            ? 'That payment method is currently unavailable. Choose another method.'
            : 'Enter a delivery address and choose an area with a confirmed or estimated fee.';
      window.TrogonsToast?.show({
        type: 'warning',
        title: 'Complete your order details',
        message: status.textContent,
      });
      return;
    }
    if (submitting) return;
    if (state.items.length === 0) {
      status.textContent = 'Add menu items before submitting your order.';
      return;
    }

    submitting = true;
    checkout.setAttribute('aria-disabled', 'true');
    status.textContent = 'Saving your order securely…';
    checkoutToastId = window.TrogonsToast?.show({
      type: 'progress',
      title: 'Saving your order…',
      message: 'We are securely submitting your order and preparing checkout.',
    }) || null;
    try {
      const apiBase = '../'.repeat(getAppDepth()) + 'backend/api/';
      const sessionResponse = await fetch(apiBase + 'auth/session.php', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (sessionResponse.status === 401) {
        rememberOrderReturn();
        window.location.replace(signInUrl);
        return;
      }
      const session = await sessionResponse.json();
      if (!sessionResponse.ok || !session.success || !session.user) {
        throw new Error('We could not verify your account. Please sign in again and retry.');
      }
      if (session.user.role !== 'guest') {
        status.textContent = 'Food orders are only available to guest accounts. Sign in with a guest account to continue.';
        if (checkoutToastId) {
          window.TrogonsToast.update(checkoutToastId, {
            type: 'warning',
            title: 'Guest account required',
            message: 'Sign in with a guest account to place a food order.',
          });
          checkoutToastId = null;
        }
        rememberOrderReturn();
        loginLink.href = signInUrl;
        loginLink.textContent = 'Sign in with a guest account';
        loginLink.hidden = false;
        loginLink.focus();
        return;
      }

      const fingerprint = cartFingerprint();
      if (!submittedOrder) {
        const orderItems = state.items.map(({ name, category, option, price, quantity }) => ({
          name,
          category,
          option,
          price,
          quantity,
        }));
        const response = await fetch(apiBase + 'customer/orders.php', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': session.csrf_token,
          },
          body: JSON.stringify({
            items: orderItems,
            note: state.note.trim(),
            fulfillment_type: state.fulfillment_type,
            delivery_address: state.fulfillment_type === 'delivery' ? state.delivery_address.trim() : '',
            delivery_zone: state.fulfillment_type === 'delivery' ? state.delivery_zone : 'resort',
            payment_method: state.payment_method,
            reservation_reference: reservationReference,
          }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.message || 'Your order could not be saved.');
        }
        submittedOrder = { reference: result.order_reference, fingerprint };
        sessionStorage.setItem(orderStateKey, JSON.stringify(submittedOrder));
      }

      if (state.payment_method === 'cash_on_delivery') {
        loginLink.hidden = true;
        status.textContent = `Food order ${submittedOrder.reference} saved. Opening your order confirmation…`;
        const confirmation = '../'.repeat(getAppDepth()) +
          `pages/public/menu/order-confirmation.html?reference=${encodeURIComponent(submittedOrder.reference)}`;
        window.location.href = confirmation;
        return;
      }

      const paymentResponse = await fetch(apiBase + 'customer/order-payment.php', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrf_token,
        },
        body: JSON.stringify({ reference: submittedOrder.reference }),
      });
      const payment = await paymentResponse.json();
      if (!paymentResponse.ok || !payment.success) {
        if (paymentResponse.status === 503 && submittedOrder) {
          loginLink.hidden = true;
          status.textContent = `Order ${submittedOrder.reference} was saved to the database, but online payment is not configured on this server yet. Contact the admin to finish payment setup; do not submit another order.`;
          if (checkoutToastId) {
            window.TrogonsToast.update(checkoutToastId, {
              type: 'warning',
              title: 'Order saved; payment setup needed',
              message: 'Your order is saved. Contact the resort before submitting another order.',
            });
            checkoutToastId = null;
          }
          return;
        }
        throw new Error(payment.message || 'Could not start secure food-order checkout.');
      }
      if (payment.paid) {
        window.location.href = payment.confirmation_url;
        return;
      }
      if (!payment.checkout_url) {
        throw new Error('The payment provider did not return a checkout link.');
      }
      loginLink.hidden = true;
      status.textContent = `Food order ${submittedOrder.reference} saved. Opening secure ${state.payment_method === 'card' ? 'card' : 'GCash'} checkout…`;
      window.location.href = payment.checkout_url;
    } catch (error) {
      console.error('[Menu order submission]', error);
      status.textContent = error.message || 'Your order could not be saved. Please try again.';
      if (checkoutToastId) {
        window.TrogonsToast.update(checkoutToastId, {
          type: 'error',
          title: 'Order could not be submitted',
          message: status.textContent,
        });
        checkoutToastId = null;
      }
    } finally {
      submitting = false;
      checkout.removeAttribute('aria-disabled');
    }
  });

  loginLink.addEventListener('click', () => {
    rememberOrderReturn();
  });

  window.TrogonsOrderCart = {
    add(item) {
      const id = [item.category, item.name, item.option, item.price].join('|');
      const existing = state.items.find(entry => entry.id === id);
      const previousQuantity = existing?.quantity || 0;
      if (existing) existing.quantity += 1;
      else state.items.push({ ...item, id, quantity: 1 });
      status.textContent = `${item.name} added to your order.`;
      update();
      window.TrogonsToast?.show({
        type: 'saved',
        title: 'Added to your order',
        message: `${item.name} was added to your order.`,
        action: {
          label: 'Undo',
          onClick: () => {
            const current = state.items.find(entry => entry.id === id);
            if (previousQuantity === 0) {
              state.items = state.items.filter(entry => entry.id !== id);
            } else if (current) {
              current.quantity = previousQuantity;
            } else {
              state.items.push({ ...item, id, quantity: previousQuantity });
            }
            update();
            window.TrogonsToast.show({
              type: 'success',
              title: 'Order change undone',
              message: previousQuantity > 0
                ? `The previous quantity for ${item.name} was restored.`
                : `${item.name} was removed from your order.`,
            });
          },
        },
      });
    }
  };

  const requireOrderAccount = document.body.dataset.orderActionsAuthRequired === 'true';
  document.addEventListener('click', async event => {
    const addButton = event.target.closest('[data-order-item]');
    const cartAction = event.target.closest('[data-cart-action]');
    if (!addButton && !cartAction) return;

    if (requireOrderAccount) {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        if (typeof window.requireBookingGuest !== 'function') {
          throw new Error('The guest account check is unavailable.');
        }
        const allowed = await window.requireBookingGuest();
        if (!allowed) return;
      } catch (error) {
        console.error('[Menu order account check]', error);
        status.textContent = 'Could not verify your account. Please sign in before changing an order.';
        return;
      }
    }

    if (addButton) {
      window.TrogonsOrderCart.add({
        name: addButton.dataset.itemName,
        price: addButton.dataset.itemPrice,
        category: addButton.dataset.itemCategory,
        option: addButton.dataset.itemOption
      });
      return;
    }

    const item = state.items.find(entry => entry.id === cartAction.dataset.cartItem);
    if (!item) return;

    if (cartAction.dataset.cartAction === 'remove' ||
      (cartAction.dataset.cartAction === 'decrease' && item.quantity === 1)) {
      state.items = state.items.filter(entry => entry.id !== item.id);
    } else if (cartAction.dataset.cartAction === 'decrease') {
      item.quantity -= 1;
    } else if (cartAction.dataset.cartAction === 'increase') {
      item.quantity += 1;
    }
    update();
  }, requireOrderAccount);

  button.addEventListener('click', () => dialog.showModal());
  dialog.querySelector('[data-close-order]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.querySelector('#menu-order-clear').addEventListener('click', () => {
    state.items = [];
    state.note = '';
    note.value = '';
    update();
  });
  note.addEventListener('input', () => {
    state.note = note.value;
    persist();
    render();
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey) load();
  });

  load();
  loadDeliveryOptions().catch((error) => {
    status.textContent = error.message;
    console.error('[Menu order options]', error);
  });
  loadSystemSettings().catch((error) => {
    status.textContent = 'Current food charges and payment options could not be loaded. Refresh the menu before checkout.';
    console.error('[Menu system settings]', error);
    render();
  });
  if (reservationContextRequired) {
    loadReservationContext().catch((error) => {
      console.error('[Room-linked menu order]', error);
      const message = error.message || 'This room booking could not be verified.';
      reservationContextVerified = false;
      reservationContextMessage = message;
      if (bookingContextDetails) bookingContextDetails.textContent = message;
      dialogReservationContext.hidden = false;
      dialogReservationDetails.textContent = message;
      if (bookingContextBanner) bookingContextBanner.hidden = false;
      render();
    });
  }
  if (window.location.hash === '#order-cart') {
    dialog.showModal();
    button.focus();
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

function getAppDepth() {
  const path  = window.location.pathname.replace(/\\/g, '/');
  const parts = path.split('/').filter(Boolean);
  const dirs     = parts.slice(0, -1);
  const rootIdx  = dirs.findIndex(p => p === 'trogons-perch-booking-system');
  const pagesIdx = dirs.findIndex(p => p === 'pages');

  if (pagesIdx !== -1) return dirs.length - pagesIdx;
  return rootIdx === -1 ? 0 : dirs.length - rootIdx - 1;
}

function getApiPrefix() {
  return '../'.repeat(getAppDepth()) + 'backend/api/auth/';
}

function getPagePrefix() {
  return '../'.repeat(getAppDepth());
}

async function initNavUserButton() {
  const navActions  = document.querySelector('.navbar-actions');
  const mobileMenu  = document.querySelector('.navbar-mobile-menu');
  const signInBtn   = navActions?.querySelector('.btn-nav-login');
  if (!navActions) return;

  const API_PREFIX  = getApiPrefix();
  const PAGE_PREFIX = getPagePrefix();

  let user = null;
  let csrfToken = '';

  try {
    const res  = await fetch(API_PREFIX + 'session.php', {
      credentials: 'include',
      cache: 'no-store',
    });
    const data = await res.json();
    if (data.success) {
      user = data.user;
      csrfToken = data.csrf_token || '';
    }
  } catch (error) {
    console.error('[Navigation account session] Could not verify the current account.', error);
    return;
  }

  if (!user) {
    // Not logged in — keep Sign In button as-is
    return;
  }

  /* ── User is logged in → hide Sign In, inject avatar button ── */
  document.querySelector('.navbar')?.classList.add('navbar--has-user');
  if (signInBtn) signInBtn.style.display = 'none';

  // Dashboard path depends on role
  const dashUrl = PAGE_PREFIX + (user.role === 'admin'
    ? 'pages/admin/dashboard/dashboard.html'
    : 'pages/customer/dashboard/dashboard.html');
  const reservationsUrl = PAGE_PREFIX + 'pages/customer/reservations/reservations.html';
  const messagesUrl     = PAGE_PREFIX + 'pages/customer/messages/messages.html';
  const profileUrl      = PAGE_PREFIX + 'pages/customer/profile/profile.html';
  const settingsUrl     = PAGE_PREFIX + 'pages/customer/settings/settings.html';
  const logoutUrl       = API_PREFIX  + 'logout.php';
  const profileImageUrl = getTrustedProfileImageUrl(user.profile_image_url, PAGE_PREFIX);
  const avatarContent = profileImageUrl
    ? `<img class="nav-user-btn__avatar-image" src="${escHtml(profileImageUrl)}" alt="" referrerpolicy="no-referrer">`
    : escHtml(user.initials);

  // Build avatar pill + dropdown
  const avatarBtn = document.createElement('div');
  avatarBtn.className = 'nav-user-btn';
  avatarBtn.id        = 'nav-user-pill';
  avatarBtn.tabIndex  = 0;
  avatarBtn.setAttribute('aria-label', `Account menu for ${user.first_name}`);
  avatarBtn.setAttribute('role', 'button');
  avatarBtn.setAttribute('aria-haspopup', 'true');
  avatarBtn.setAttribute('aria-expanded', 'false');
  avatarBtn.innerHTML = `
    <span class="nav-user-btn__avatar-wrap">
      <span class="nav-user-btn__avatar">${avatarContent}</span>
      <span class="nav-user-btn__unread-badge" data-nav-unread-count hidden aria-hidden="true"></span>
    </span>
    <span class="nav-user-btn__name">${escHtml(user.first_name)}</span>
    <div class="nav-user-dropdown" role="menu">
      <div class="nav-user-dropdown__header">
        <strong>${escHtml(user.name)}</strong>
        <span>${escHtml(user.email)}</span>
      </div>
      <a href="${dashUrl}" role="menuitem">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
        My Dashboard
      </a>
      <a href="${reservationsUrl}" role="menuitem">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
        My Reservations
      </a>
      <a href="${messagesUrl}" data-user-messages-link role="menuitem">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>
        Messages
        <span class="nav-user-message-count" data-nav-unread-count hidden aria-hidden="true"></span>
      </a>
      <a href="${profileUrl}" role="menuitem">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        My Profile
      </a>
      <a href="${settingsUrl}" role="menuitem">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M4.93 4.93l2.12 2.12m9.9 9.9 2.12 2.12M2 12h3m14 0h3M4.93 19.07l2.12-2.12m9.9-9.9 2.12-2.12"/></svg>
        Settings
      </a>
      <div class="dropdown-divider"></div>
      <a href="#" class="dropdown-logout" id="nav-user-logout" role="menuitem">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        Sign Out
      </a>
    </div>
  `;
  avatarBtn.querySelector('.nav-user-btn__avatar-image')?.addEventListener('error', (event) => {
    const image = event.currentTarget;
    const avatar = image.parentElement;
    image.remove();
    avatar.textContent = String(user.initials || '').slice(0, 2);
  }, { once: true });

  // Insert AFTER Book Stay button (at the very end of navbar-actions)
  navActions.appendChild(avatarBtn);

  // Toggle dropdown open/close
  avatarBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = avatarBtn.classList.toggle('is-open');
    avatarBtn.setAttribute('aria-expanded', String(isOpen));
  });
  avatarBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      avatarBtn.click();
    } else if (e.key === 'Escape') {
      avatarBtn.classList.remove('is-open');
      avatarBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Close on outside click
  document.addEventListener('click', () => {
    avatarBtn.classList.remove('is-open');
    avatarBtn.setAttribute('aria-expanded', 'false');
  });

  const signOut = async (e) => {
    e.preventDefault();
    try {
      if (!await askNavLogoutConfirmation()) return;
    } catch (error) {
      console.error('[Navigation logout] Could not show logout confirmation.', error);
      window.alert('Could not open the logout confirmation. Please try again.');
      return;
    }
    try {
      const response = await fetch(logoutUrl, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': csrfToken },
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Sign out failed. Please try again.');
      }

      sessionStorage.removeItem('tp_user');
      sessionStorage.removeItem('tp_csrf_token');
      window.location.href = PAGE_PREFIX + 'pages/auth/login/login.html';
    } catch (error) {
      console.error('[Navigation logout] Could not end the account session.', error);
      window.alert('Sign out failed. Please try again.');
    }
  };
  document.getElementById('nav-user-logout')?.addEventListener('click', signOut);

  /* ── Mobile menu: inject user greeting + dashboard link ── */
  if (mobileMenu) {
    const mobileSignIn = mobileMenu.querySelector('a[href*="login"]');
    if (mobileSignIn) mobileSignIn.style.display = 'none';

    const mobileUserSection = document.createElement('div');
    mobileUserSection.className = 'mobile-nav-user-section';
    mobileUserSection.innerHTML = `
      <p class="mobile-nav-user-name">Signed in as <strong>${escHtml(user.first_name)}</strong></p>
      <a href="${dashUrl}" class="mobile-nav-link" style="display:block;">⊞ &nbsp;My Dashboard</a>
      <a href="${reservationsUrl}" class="mobile-nav-link" style="display:block;">☰ &nbsp;My Reservations</a>
      <a href="${messagesUrl}" class="mobile-nav-link" data-user-messages-link style="display:flex;align-items:center;justify-content:space-between;gap:.6rem;">
        Messages
        <span class="nav-user-message-count" data-nav-unread-count hidden aria-hidden="true"></span>
      </a>
      <a href="${profileUrl}" class="mobile-nav-link" style="display:block;">My Profile</a>
      <a href="${settingsUrl}" class="mobile-nav-link" style="display:block;">Settings</a>
      <button type="button" class="mobile-nav-signout" id="mobile-nav-user-logout">
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M8 3H4.5A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17H8m3-3 4-4-4-4m4 4H7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        Sign Out
      </button>
    `;
    mobileUserSection.querySelector('#mobile-nav-user-logout')?.addEventListener('click', signOut);
    // Append before mobile-nav-actions div
    const mobileActions = mobileMenu.querySelector('.mobile-nav-actions');
    mobileMenu.insertBefore(mobileUserSection, mobileActions || null);
  }

  if (user.role === 'guest') {
    const accountBadge = avatarBtn.querySelector('.nav-user-btn__unread-badge');
    const messagesLinks = [...document.querySelectorAll('[data-user-messages-link]')];
    const countBadges = [...avatarBtn.querySelectorAll('[data-nav-unread-count]')];
    const mobileBadge = mobileMenu?.querySelector('.mobile-nav-user-section [data-nav-unread-count]');
    if (mobileBadge) countBadges.push(mobileBadge);
    let loadingMessageCount = false;

    const setUnreadCount = (unreadCount) => {
      const label = `${unreadCount} unread message${unreadCount === 1 ? '' : 's'}`;
      const visibleCount = unreadCount > 99 ? '99+' : String(unreadCount);
      countBadges.forEach((badge) => {
        badge.hidden = unreadCount === 0;
        badge.textContent = unreadCount === 0 ? '' : visibleCount;
        badge.title = unreadCount === 0 ? '' : label;
      });
      if (accountBadge) {
        accountBadge.hidden = unreadCount === 0;
        accountBadge.textContent = unreadCount === 0 ? '' : visibleCount;
        accountBadge.title = unreadCount === 0 ? '' : label;
      }
      avatarBtn.setAttribute(
        'aria-label',
        unreadCount === 0
          ? `Account menu for ${user.first_name}`
          : `Account menu for ${user.first_name}, ${label}`
      );
      messagesLinks.forEach((link) => {
        if (unreadCount === 0) link.removeAttribute('aria-label');
        else link.setAttribute('aria-label', `Messages, ${label}`);
      });
    };

    const refreshUnreadMessageCount = async () => {
      if (loadingMessageCount) return;
      loadingMessageCount = true;
      try {
        const response = await fetch(
          `${PAGE_PREFIX}backend/api/customer/messages.php?summary=1`,
          { credentials: 'same-origin', cache: 'no-store' }
        );
        const result = await response.json();
        if (!response.ok || !result.success || !Number.isInteger(result.unread_count) ||
            result.unread_count < 0) {
          throw new Error(result.message || 'Unread message count could not be loaded.');
        }
        setUnreadCount(result.unread_count);
      } catch (error) {
        console.error('[Navigation messages badge] Could not load unread messages.', error);
      } finally {
        loadingMessageCount = false;
      }
    };

    void refreshUnreadMessageCount();
    window.setInterval(() => {
      if (!document.hidden) void refreshUnreadMessageCount();
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void refreshUnreadMessageCount();
    });
  }
}

function escHtml(str) {
  const map = { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' };
  return String(str || '').replace(/[&<>"']/g, c => map[c]);
}

function getTrustedProfileImageUrl(value, pagePrefix = '') {
  if (typeof value !== 'string' || value.length > 2048) return '';

  try {
    if (value.startsWith('uploads/profile/')) {
      const appRoot = new URL(pagePrefix || './', window.location.href);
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
    const hosts = new Set([
      'lh3.googleusercontent.com',
      'lh4.googleusercontent.com',
      'lh5.googleusercontent.com',
      'lh6.googleusercontent.com',
      'graph.facebook.com',
      'platform-lookaside.fbsbx.com',
    ]);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      hosts.has(url.hostname.toLowerCase())
      ? url.href
      : '';
  } catch (error) {
    console.warn('[Navigation account avatar] The profile image URL is invalid.', error);
    return '';
  }
}
