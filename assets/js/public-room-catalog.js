(() => {
  const isPublicPage = window.location.pathname.includes('/pages/public/');
  const appRoot = new URL('../../', document.currentScript.src);
  const endpoint = isPublicPage
    ? '../../../backend/api/public/accommodations.php'
    : 'backend/api/public/accommodations.php';
  const availabilityEndpoint = isPublicPage
    ? '../../../backend/api/public/availability.php'
    : 'backend/api/public/availability.php';
  const bookingUrl = isPublicPage
    ? '../booking/step-1-dates.html'
    : 'pages/public/booking/step-1-dates.html';
  const contactUrl = isPublicPage
    ? '../contact/contact.html'
    : 'pages/public/contact/contact.html';
  const publicList = document.getElementById('public-room-catalog');
  const publicState = document.getElementById('public-room-state');
  const menuList = document.getElementById('menu-room-catalog');
  const menuState = document.getElementById('menu-room-state');
  const availabilityForm = document.getElementById('room-availability-form');
  const availabilityState = document.getElementById('room-availability-message');
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  let availabilityRequest = 0;

  function startAvailabilityRefresh(refresh) {
    window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 30000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refresh();
    });
  }

  function fromRate(room) {
    return room.starting_rate_pesos === null || room.starting_rate_pesos === undefined
      ? 'Rate not configured'
      : `From ${money.format(Number(room.starting_rate_pesos))} / night`;
  }

  function imageUrl(value) {
    if (typeof value !== 'string' || value.trim() === '') return '';
    try {
      const url = new URL(value.trim(), appRoot);
      return url.origin === appRoot.origin && url.pathname.startsWith(appRoot.pathname) ? url.href : '';
    } catch (error) {
      console.error('[Public room catalog] Invalid cover image URL.', error);
      return '';
    }
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function createPublicCard(room) {
    const card = element('article', undefined, 'accom-card-v2');
    card.dataset.roomId = String(room.id);
    card.dataset.category = normalizeCategory(room.category);
    const imagePath = imageUrl(room.cover_image);
    if (imagePath) {
      const imageWrap = element('div', undefined, 'accom-card-v2__img');
      const image = element('img');
      image.src = imagePath;
      image.alt = room.name;
      image.loading = 'lazy';
      imageWrap.append(image);
      card.append(imageWrap);
    }

    const body = element('div', undefined, 'accom-card-v2__body');
    body.append(
      element('span', room.category, 'accom-card-v2__category-sub'),
      element('h3', room.name, 'accom-card-v2__title'),
      element('p', room.description || 'Details coming soon.')
    );
    const specs = element('div', undefined, 'accom-card-v2__specs');
    specs.append(element('span', `Up to ${room.max_guests} guests`));
    specs.append(element('span', `${room.active_units} active unit(s)`));
    body.append(specs);

    const footer = element('div', undefined, 'accom-card-v2__footer');
    const price = element('div', undefined, 'accom-card-v2__price');
    price.append(
      element('span', fromRate(room), 'accom-card-v2__price-num'),
      element('span', 'STARTING NIGHTLY RATE', 'accom-card-v2__price-label')
    );
    const book = element('a', 'Check dates', 'btn btn-primary btn-sm');
    book.href = bookingUrl;
    book.dataset.bookingLink = 'true';
    book.dataset.availableLabel = book.textContent;
    book.addEventListener('click', (event) => {
      if (book.getAttribute('aria-disabled') === 'true') {
        event.preventDefault();
        return;
      }
      rememberPreferredRoom(room);
    });
    footer.append(price, book);
    body.append(footer);
    card.append(body);
    return card;
  }

  function createPublicInquiryCard(room) {
    const card = element('article', undefined, 'accom-card-v2 accom-card-v2--inquiry');
    card.dataset.category = normalizeCategory(room.category);
    const imageWrap = element('div', undefined, 'accom-card-v2__img');
    const image = element('img');
    image.src = new URL(room.image, appRoot).href;
    image.alt = room.name;
    image.loading = 'lazy';
    imageWrap.append(element('span', room.category, 'accom-badge'), image);
    card.append(imageWrap);

    const body = element('div', undefined, 'accom-card-v2__body');
    body.append(
      element('span', room.category, 'accom-card-v2__category-sub'),
      element('h3', room.name, 'accom-card-v2__title'),
      element('p', room.description)
    );
    const specs = element('div', undefined, 'accom-card-v2__specs');
    specs.append(element('span', `Up to ${room.maxGuests} guests`));
    body.append(specs);

    const footer = element('div', undefined, 'accom-card-v2__footer accom-card-v2__footer--inquiry');
    const note = element('div', undefined, 'accom-card-v2__price');
    note.append(
      element('span', 'Rate on inquiry'),
      element('span', 'Confirm price and availability with us')
    );
    const contact = element('a', 'Ask about availability', 'btn btn-primary btn-sm');
    contact.href = `${contactUrl}?room=${encodeURIComponent(room.name)}`;
    footer.append(note, contact);
    body.append(footer);
    card.append(body);
    return card;
  }

  function rememberPreferredRoom(room) {
    sessionStorage.setItem('tp_booking_preferred_room', JSON.stringify({
      id: Number(room.id),
      slug: room.slug,
      name: room.name,
    }));
  }

  function createMenuCard(room) {
    const card = element('article', undefined, 'menu-room-card');
    card.dataset.roomId = String(room.id);
    card.dataset.searchText = [
      room.name,
      room.category,
      room.description,
      `${room.max_guests} guests`,
      `${room.active_units} active units`,
      room.starting_rate_pesos,
    ].filter(Boolean).join(' ');
    const imageWrap = element('div', undefined, 'menu-room-card__img-wrap');
    const badge = element('span', room.category || 'Stay', 'menu-room-badge');
    const imagePath = imageUrl(room.cover_image);
    if (imagePath) {
      const image = element('img');
      image.className = 'menu-room-card__img';
      image.src = imagePath;
      image.alt = room.name;
      image.loading = 'lazy';
      imageWrap.append(badge, image);
    } else {
      imageWrap.classList.add('is-empty');
      imageWrap.append(badge, element('span', room.name, 'menu-room-card__placeholder'));
    }
    card.append(imageWrap);

    const body = element('div', undefined, 'menu-room-card__body');
    const specs = element('div', undefined, 'menu-room-card__specs');
    const unitLabel = room.active_units === 1 ? '1 active unit' : `${room.active_units} active units`;
    specs.append(
      element('span', `Up to ${room.max_guests} guests`),
      element('span', room.active_units > 0 ? unitLabel : 'Ask about availability')
    );
    const footer = element('div', undefined, 'menu-room-card__footer');
    const price = element('div', undefined, 'menu-room-card__price-wrap');
    price.append(
      element('span', fromRate(room), 'menu-room-card__price'),
      element('span', 'Starting nightly rate', 'menu-room-card__price-label')
    );
    const actions = element('div', undefined, 'menu-room-card__actions');
    const details = element('a', 'Details', 'btn btn-outline btn-sm');
    const detailsTarget = isPublicPage
      ? '../accommodation-details/accommodation-details.html'
      : 'pages/public/accommodation-details/accommodation-details.html';
    details.href = `${detailsTarget}?id=${encodeURIComponent(room.slug)}`;
    const book = element('a', 'Book stay', 'btn btn-primary btn-sm');
    book.href = bookingUrl;
    book.dataset.bookingLink = 'true';
    book.dataset.availableLabel = book.textContent;
    book.addEventListener('click', (event) => {
      if (book.getAttribute('aria-disabled') === 'true') {
        event.preventDefault();
        return;
      }
      rememberPreferredRoom(room);
    });
    actions.append(details, book);
    footer.append(price, actions);
    body.append(
      element('span', room.category, 'menu-room-card__category'),
      element('h3', room.name, 'menu-room-card__title'),
      element('p', room.description || `A published stay for up to ${room.max_guests} guests.`, 'menu-room-card__desc'),
      specs,
      footer
    );
    card.append(body);
    return card;
  }

  function createMenuEmptyState() {
    const state = element('div', undefined, 'menu-room-empty');
    state.append(
      element('span', 'Room information', 'menu-room-empty__eyebrow'),
      element('h3', 'No rooms are published yet', 'menu-room-empty__title'),
      element('p', 'Room information is shown for reference. Contact us to confirm rates and availability while published inventory is unavailable.', 'menu-room-empty__copy')
    );
    const contact = element('a', 'Contact Trogon’s Perch', 'btn btn-outline btn-sm');
    contact.href = 'mailto:trogonsperchsiargao@gmail.com?subject=Room%20availability%20inquiry';
    fetch(new URL('backend/api/public/system-settings.php', appRoot), {
      credentials: 'same-origin',
      cache: 'no-store',
    }).then(async (response) => {
      const result = await response.json();
      if (!response.ok || !result.success || !result.settings) {
        throw new Error(result.message || 'Resort contact details could not be loaded.');
      }
      contact.href = `mailto:${result.settings.resort_email}?subject=Room%20availability%20inquiry`;
    }).catch((error) => {
      console.error('[Public room catalog contact]', error);
    });
    state.append(contact);
    return state;
  }

  function createInquiryRoomCard(room) {
    const card = element('article', undefined, 'menu-room-card menu-room-card--inquiry');
    card.dataset.searchText = [
      room.name,
      room.category,
      room.description,
      `${room.maxGuests} guests`,
    ].filter(Boolean).join(' ');
    const imageWrap = element('div', undefined, 'menu-room-card__img-wrap');
    const image = element('img');
    image.className = 'menu-room-card__img';
    image.src = new URL(room.image, appRoot).href;
    image.alt = room.name;
    image.loading = 'lazy';
    imageWrap.append(element('span', room.category, 'menu-room-badge'), image);
    card.append(imageWrap);

    const body = element('div', undefined, 'menu-room-card__body');
    body.append(
      element('span', room.category, 'menu-room-card__category'),
      element('h3', room.name, 'menu-room-card__title'),
      element('p', room.description, 'menu-room-card__desc')
    );
    const specs = element('div', undefined, 'menu-room-card__specs');
    specs.append(element('span', `Up to ${room.maxGuests} guests`));
    const footer = element('div', undefined, 'menu-room-card__footer');
    const price = element('div', undefined, 'menu-room-card__price-wrap');
    price.append(
      element('span', 'Rate on inquiry', 'menu-room-card__price'),
      element('span', 'Confirm price and availability with us', 'menu-room-card__price-label')
    );
    const actions = element('div', undefined, 'menu-room-card__actions');
    const inquiry = element('a', 'Ask about availability', 'btn btn-primary btn-sm');
    inquiry.href = `${contactUrl}?room=${encodeURIComponent(room.name)}`;
    actions.append(inquiry);
    footer.append(price, actions);
    body.append(specs, footer);
    card.append(body);
    return card;
  }

  function createInquiryRooms() {
    const rooms = [
      {
        name: 'Treetop Canopy Suite',
        category: 'Suite Sanctuary',
        description: 'A quiet canopy suite for two, with a king bed and a view into the trees.',
        maxGuests: 2,
        image: 'assets/images/r1.jpg',
      },
      {
        name: 'Oceanfront Villa',
        category: 'Private Villa',
        description: 'A private oceanfront villa with room for four and two king beds.',
        maxGuests: 4,
        image: 'assets/images/r2.jpg',
      },
      {
        name: 'Forest Hideaway Loft',
        category: 'Forest Hideaway',
        description: 'A cliffside loft for two, set back in the forest with a queen bed.',
        maxGuests: 2,
        image: 'assets/images/t3.jpg',
      },
    ];
    return rooms.map(createInquiryRoomCard);
  }

  function createAccommodationsInquiryRooms() {
    return [
      {
        name: 'Treetop Canopy Suite',
        category: 'Suite Sanctuary',
        description: 'A quiet canopy suite for two, with a king bed and a view into the trees.',
        maxGuests: 2,
        image: 'assets/images/r1.jpg',
      },
      {
        name: 'Oceanfront Villa',
        category: 'Private Villa',
        description: 'A private oceanfront villa with room for four and two king beds.',
        maxGuests: 4,
        image: 'assets/images/r2.jpg',
      },
      {
        name: 'Forest Hideaway Loft',
        category: 'Forest Hideaway',
        description: 'A cliffside loft for two, set back in the forest with a queen bed.',
        maxGuests: 2,
        image: 'assets/images/t3.jpg',
      },
    ].map(createPublicInquiryCard);
  }

  function normalizeCategory(category) {
    return String(category || 'Other').trim().toLocaleLowerCase();
  }

  function setupRoomFilters(list) {
    const filters = document.getElementById('public-room-filters');
    if (!filters || !list) return;

    const categories = new Map();
    list.querySelectorAll('.accom-card-v2').forEach(card => {
      const category = card.dataset.category || normalizeCategory(
        card.querySelector('.accom-card-v2__category-sub')?.textContent
      );
      card.dataset.category = category;
      const label = card.querySelector('.accom-card-v2__category-sub')?.textContent.trim() || 'Other';
      categories.set(category, label);
    });

    if (!categories.size) {
      filters.hidden = true;
      return;
    }

    const options = [['all', 'All stays'], ...Array.from(categories.entries())];
    filters.replaceChildren(...options.map(([value, label], index) => {
      const button = element('button', label, 'catalog-category-filter');
      button.type = 'button';
      button.dataset.category = value;
      button.setAttribute('aria-pressed', String(index === 0));
      return button;
    }));
    filters.hidden = false;
    filters.onclick = event => {
      const button = event.target.closest('button[data-category]');
      if (!button || !filters.contains(button)) return;
      const selectedCategory = button.dataset.category;
      filters.querySelectorAll('button[data-category]').forEach(option => {
        option.setAttribute('aria-pressed', String(option === button));
      });
      list.querySelectorAll('.accom-card-v2').forEach(card => {
        card.hidden = selectedCategory !== 'all' && card.dataset.category !== selectedCategory;
      });
    };
  }

  function localDateValue(date) {
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
  }

  function setCardAvailability(card, status, availableUnits) {
    let badge = card.querySelector('.room-availability-badge');
    const messages = {
      available: 'AVAILABLE',
      not_available: 'NOT AVAILABLE',
      no_active_units: 'NO ACTIVE UNITS',
      rates_not_configured: 'RATE NOT CONFIGURED',
      guest_limit: 'DOES NOT FIT GUEST COUNT',
    };
    const bookingLink = card.querySelector('[data-booking-link]');
    if (bookingLink) {
      if (status && status !== 'available') {
        bookingLink.setAttribute('aria-disabled', 'true');
        bookingLink.setAttribute('tabindex', '-1');
        bookingLink.textContent = 'Unavailable';
        bookingLink.title = messages[status] || 'Availability could not be confirmed';
      } else {
        bookingLink.removeAttribute('aria-disabled');
        bookingLink.removeAttribute('tabindex');
        bookingLink.textContent = bookingLink.dataset.availableLabel;
        bookingLink.removeAttribute('title');
      }
    }
    if (!status) {
      badge?.remove();
      return;
    }

    if (!badge) {
      badge = element('p', undefined, 'room-availability-badge');
      const title = card.querySelector('.accom-card-v2__title, .menu-room-card__title');
      title?.after(badge);
    }
    badge.className = `room-availability-badge is-${status}`;
    const availableCount = Number(availableUnits);
    badge.textContent = status === 'available' && Number.isFinite(availableCount)
      ? `AVAILABLE · ${availableCount} UNIT${availableCount === 1 ? '' : 'S'}`
      : messages[status] || 'Availability could not be confirmed';
  }

  function resetAvailability(state = availabilityState) {
    availabilityRequest += 1;
    document.querySelectorAll('#public-room-catalog .accom-card-v2, #menu-room-catalog .menu-room-card')
      .forEach(card => setCardAvailability(card, null));
    if (state) {
      state.textContent = 'Choose dates and check availability to see which rooms are open.';
      state.hidden = false;
      state.classList.remove('is-error');
      state.classList.remove('availability-result-sr-only');
    }
  }

  async function checkAvailability(rooms, checkIn, checkOut, guestCount, state, selectionIsCurrent = () => true) {
    const requestId = ++availabilityRequest;
    const query = new URLSearchParams({
      check_in: checkIn,
      check_out: checkOut,
      adults: String(guestCount),
      children: '0',
    });
    state.textContent = 'Checking room availability…';
    state.hidden = false;
    state.classList.remove('is-error');
    state.classList.remove('availability-result-sr-only');

    try {
      const response = await fetch(`${availabilityEndpoint}?${query}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.availability_by_accommodation)) {
        throw new Error(result.message || 'Room availability could not be checked.');
      }
      if (requestId !== availabilityRequest || !selectionIsCurrent()) return;

      const statusByRoomId = new Map(result.availability_by_accommodation.map(item => [
        Number(item.accommodation.id),
        item,
      ]));
      document.querySelectorAll(
        '#public-room-catalog .accom-card-v2, #menu-room-catalog .menu-room-card'
      ).forEach(card => {
        const room = rooms.find(item => Number(item.id) === Number(card.dataset.roomId));
        const availability = statusByRoomId.get(Number(card.dataset.roomId));
        const status = availability?.availability_status
          || (room && Number(room.max_guests) < guestCount ? 'guest_limit' : 'no_active_units');
        setCardAvailability(card, status, availability?.available_units);
      });
      state.textContent = `Availability refreshed for ${checkIn} to ${checkOut}.`;
      state.classList.add('availability-result-sr-only');
    } catch (error) {
      if (requestId !== availabilityRequest || !selectionIsCurrent()) return;
      resetAvailability(state);
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Public room availability]', error);
    }
  }

  function setupAvailabilityCheck(rooms) {
    if (!rooms.length) {
      availabilityForm?.setAttribute('hidden', '');
      return;
    }

    const today = localDateValue(new Date());
    const tomorrowDate = new Date();
    tomorrowDate.setDate(tomorrowDate.getDate() + 1);
    const tomorrow = localDateValue(tomorrowDate);

    if (availabilityForm) {
      const checkIn = availabilityForm.elements.namedItem('check_in');
      const checkOut = availabilityForm.elements.namedItem('check_out');
      const guests = availabilityForm.elements.namedItem('guests');
      checkIn.min = today;
      checkOut.min = today;
      checkIn.value = checkIn.value || today;
      checkOut.value = checkOut.value || tomorrow;
      const earliestCheckOut = new Date(`${checkIn.value}T00:00:00`);
      earliestCheckOut.setDate(earliestCheckOut.getDate() + 1);
      checkOut.min = localDateValue(earliestCheckOut);
      if (checkOut.value <= checkIn.value) checkOut.value = checkOut.min;

      let availabilityTimer;

      const checkCurrentDates = () => {
        const guestCount = Number(guests.value);
        const selectionIsCurrent = () => checkIn.value === currentCheckIn
          && checkOut.value === currentCheckOut
          && Number(guests.value) === guestCount;
        const currentCheckIn = checkIn.value;
        const currentCheckOut = checkOut.value;
        if (!currentCheckIn || !currentCheckOut || currentCheckOut <= currentCheckIn) {
          availabilityState.textContent = 'Choose a valid check-in and check-out date.';
          availabilityState.hidden = false;
          availabilityState.classList.add('is-error');
          return;
        }
        checkAvailability(rooms, currentCheckIn, currentCheckOut, guestCount, availabilityState, selectionIsCurrent);
      };

      checkIn.addEventListener('change', () => {
        const earliestCheckOut = new Date(`${checkIn.value}T00:00:00`);
        earliestCheckOut.setDate(earliestCheckOut.getDate() + 1);
        checkOut.min = localDateValue(earliestCheckOut);
        if (checkOut.value < checkOut.min) checkOut.value = checkOut.min;
        resetAvailability();
        window.clearTimeout(availabilityTimer);
        availabilityTimer = window.setTimeout(checkCurrentDates, 300);
      });
      [checkOut, guests].forEach(input => input.addEventListener('change', () => {
        resetAvailability();
        window.clearTimeout(availabilityTimer);
        availabilityTimer = window.setTimeout(checkCurrentDates, 300);
      }));
      availabilityForm.addEventListener('submit', event => {
        event.preventDefault();
        checkCurrentDates();
      });
      checkCurrentDates();
      startAvailabilityRefresh(checkCurrentDates);
      return;
    }

    if (!publicList || !publicState) return;

    const bookingForm = document.querySelector('.booking-bar-card');
    const checkIn = bookingForm?.querySelector('#home-booking-checkin');
    const checkOut = bookingForm?.querySelector('#home-booking-checkout');
    const guests = bookingForm?.querySelector('#home-booking-guests');
    const defaultCheckInDate = new Date();
    defaultCheckInDate.setDate(defaultCheckInDate.getDate() + 1);
    const defaultCheckIn = localDateValue(defaultCheckInDate);
    const followingDate = new Date(defaultCheckInDate);
    followingDate.setDate(followingDate.getDate() + 1);
    const defaultCheckOut = localDateValue(followingDate);
    if (checkIn) {
      checkIn.min = today;
      checkIn.value = checkIn.value || defaultCheckIn;
    }
    if (checkOut) {
      checkOut.min = checkIn?.value || defaultCheckIn;
      checkOut.value = checkOut.value || defaultCheckOut;
    }
    const guestCount = Number(guests?.value || 2);
    let availabilityTimer;

    const checkSelectedDates = () => {
      if (!checkIn?.value || !checkOut?.value || checkOut.value <= checkIn.value) {
        resetAvailability(publicState);
        publicState.textContent = 'Choose valid dates above to update room availability.';
        return;
      }
      const selectedCheckIn = checkIn.value;
      const selectedCheckOut = checkOut.value;
      const selectedGuests = Number(guests?.value || 2);
      const selectionIsCurrent = () => checkIn.value === selectedCheckIn
        && checkOut.value === selectedCheckOut
        && Number(guests?.value || 2) === selectedGuests;
      checkAvailability(rooms, selectedCheckIn, selectedCheckOut, selectedGuests, publicState, selectionIsCurrent);
    };
    [checkIn, checkOut, guests].filter(Boolean).forEach(input => {
      input.addEventListener('change', () => {
        if (input === checkIn && checkOut) {
          const earliestCheckOut = new Date(`${checkIn.value}T00:00:00`);
          earliestCheckOut.setDate(earliestCheckOut.getDate() + 1);
          checkOut.min = localDateValue(earliestCheckOut);
          if (checkOut.value < checkOut.min) checkOut.value = checkOut.min;
        }
        resetAvailability(publicState);
        window.clearTimeout(availabilityTimer);
        availabilityTimer = window.setTimeout(checkSelectedDates, 300);
      });
    });
    checkSelectedDates();
    startAvailabilityRefresh(checkSelectedDates);
  }

  async function load() {
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Published room inventory could not be loaded.');
      }

      const rooms = result.accommodations;
      const isHomePage = Boolean(publicList && !isPublicPage);
      const visibleRooms = isHomePage
        ? rooms.filter(room => room.display_on_home !== false)
        : rooms;
      if (publicList) {
        publicList.replaceChildren(...(visibleRooms.length
          ? visibleRooms.map(createPublicCard)
          : createAccommodationsInquiryRooms()));
        publicList.hidden = false;
        setupRoomFilters(publicList);
        publicState.textContent = visibleRooms.length
          ? ''
          : 'No accommodations are published for online booking yet. Contact us for room information and availability.';
        publicState.hidden = visibleRooms.length > 0;
      }
      if (menuList) {
        menuList.replaceChildren(...(rooms.length
          ? rooms.map(createMenuCard)
          : [...createInquiryRooms(), createMenuEmptyState()]));
        menuList.hidden = false;
        menuState.textContent = rooms.length
          ? ''
          : 'No accommodations are published for online booking yet. Contact us for room information and availability.';
        menuState.hidden = rooms.length > 0;
      }
      setupAvailabilityCheck(rooms);
    } catch (error) {
      if (publicList) {
        publicList.replaceChildren();
        publicList.hidden = false;
        publicState.textContent = error.message;
        publicState.hidden = false;
        publicState.classList.add('is-error');
      }
      if (menuList) {
        menuList.replaceChildren();
        menuList.hidden = false;
        menuState.textContent = error.message;
        menuState.classList.add('is-error');
      }
      console.error('[Public room catalog]', error);
    }
  }

  load();
})();
