(() => {
  const appRoot = new URL('../../', document.currentScript.src);
  const accommodationsUrl = new URL('backend/api/public/accommodations.php', appRoot);
  const availabilityUrl = new URL('backend/api/public/availability.php', appRoot);
  const main = document.getElementById('room-details-main');
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  let availabilityRequest = 0;
  let availabilityTimer;
  const aliases = {
    'canopy-suite': 'treetop-canopy-suite',
    'forest-hideaway': 'forest-hideaway-loft',
  };
  const roomId = new URLSearchParams(window.location.search).get('id') || '';
  const requestedSlug = aliases[roomId] || roomId;
  const form = document.createElement('form');
  form.id = 'room-availability-form';
  form.className = 'availability-form';

  function localDateValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function createField(labelText, id, type, value, min) {
    const label = element('label', labelText);
    const input = element('input');
    input.id = id;
    input.type = type;
    input.required = true;
    if (value !== undefined) input.value = value;
    if (min !== undefined) input.min = String(min);
    label.append(input);
    return { label, input };
  }

  const today = new Date();
  const checkInDefault = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const checkOutDefault = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2);
  const checkIn = createField('Check-in', 'room-check-in', 'date', localDateValue(checkInDefault));
  const checkOut = createField('Check-out', 'room-check-out', 'date', localDateValue(checkOutDefault));
  checkIn.input.min = localDateValue(today);
  checkOut.input.min = localDateValue(checkOutDefault);
  const dateFields = element('div', undefined, 'availability-form__dates');
  dateFields.append(checkIn.label, checkOut.label);

  const adults = createField('Adults', 'room-adults', 'number', 2, 1);
  adults.input.max = '20';
  const children = createField('Children', 'room-children', 'number', 0, 0);
  children.input.max = '20';
  const guestFields = element('div', undefined, 'availability-form__guests');
  guestFields.append(adults.label, children.label);

  const checkButton = element('button', 'Check availability', 'btn btn-outline btn-lg');
  checkButton.type = 'submit';
  checkButton.style.width = '100%';
  checkButton.style.justifyContent = 'center';
  form.append(dateFields, guestFields, checkButton);

  const message = element('p');
  message.id = 'room-availability-message';
  message.setAttribute('role', 'status');
  message.setAttribute('aria-live', 'polite');
  const bookingLink = element('a', 'Continue to Booking →', 'btn btn-primary btn-lg');
  bookingLink.id = 'room-booking-link';
  bookingLink.href = '../booking/step-1-dates.html';
  bookingLink.setAttribute('aria-disabled', 'true');
  bookingLink.style.width = '100%';
  bookingLink.style.justifyContent = 'center';
  bookingLink.style.textAlign = 'center';
  bookingLink.style.borderRadius = '50px';
  bookingLink.style.fontWeight = '600';

  let room;

  function resetAvailability() {
    availabilityRequest += 1;
    bookingLink.setAttribute('aria-disabled', 'true');
    checkButton.disabled = false;
    checkButton.textContent = 'Check availability';
    message.textContent = '';
    message.classList.remove('is-error');
  }

  function showError(text) {
    message.textContent = text;
    message.classList.add('is-error');
  }

  function applyRoomDetails(selectedRoom) {
    room = selectedRoom;
    document.title = `${room.name} — Trogon's Perch | Siargao Island`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', room.description || room.name);

    const title = document.querySelector('.section-title');
    if (title) title.textContent = room.name;

    const header = title?.parentElement;
    const headerSpecs = header?.querySelector('div');
    if (headerSpecs) {
      headerSpecs.replaceChildren(
        element('span', room.starting_rate_pesos === null
          ? 'Rate not configured'
          : `From ${money.format(room.starting_rate_pesos)} / night`),
        element('span', `• Max ${room.max_guests} guests`)
      );
    }

    const category = document.querySelector('.section-eyebrow');
    if (category) category.textContent = `• ${room.category || 'ACCOMMODATION'}`;

    const mainImage = document.querySelector('.details-gallery__main img');
    if (mainImage) {
      mainImage.src = new URL(room.cover_image, appRoot).href;
      mainImage.alt = room.name;
    }
    document.querySelector('.details-gallery__side')?.remove();

    const overviewHeading = document.querySelector('.details-layout-grid h2');
    if (overviewHeading) overviewHeading.textContent = 'About this stay';
    const overview = document.querySelector('.details-layout-grid > div > p');
    if (overview) overview.textContent = room.description || 'More details about this stay will be available soon.';

    const amenitiesHeading = Array.from(document.querySelectorAll('.details-layout-grid h3'))
      .find((heading) => heading.textContent.includes('Included Amenities'));
    amenitiesHeading?.remove();
    document.querySelector('.amenities-feature-grid')?.remove();

    const specificationsHeading = Array.from(document.querySelectorAll('.details-layout-grid h3'))
      .find((heading) => heading.textContent.includes('Villa Specifications'));
    if (specificationsHeading) specificationsHeading.textContent = 'Room information';
    const table = document.querySelector('.spec-table');
    if (table) {
      table.replaceChildren();
      [
        ['Category', room.category || 'Accommodation'],
        ['Maximum guests', String(room.max_guests)],
        ['Active units', String(room.active_units)],
      ].forEach(([label, value]) => {
        const row = element('tr');
        row.append(element('td', label), element('td', value));
        table.append(row);
      });
    }

    const widgetHeader = document.querySelector('.booking-widget-card > div');
    if (widgetHeader) {
      widgetHeader.replaceChildren(
        element('span', room.starting_rate_pesos === null
          ? 'Rate not configured'
          : `From ${money.format(room.starting_rate_pesos)} / night`)
      );
    }
    const widgetParagraph = document.querySelector('.booking-widget-card > p');
    if (widgetParagraph) widgetParagraph.textContent = 'Choose your stay dates to check availability and the exact nightly rate.';
    const oldBookingLink = document.querySelector('.booking-widget-card > a');
    oldBookingLink?.replaceWith(form, message, bookingLink);
    const widgetNote = document.querySelector('.booking-widget-card > div:last-child');
    if (widgetNote) widgetNote.textContent = 'Availability is checked again before booking is confirmed.';
    main.style.visibility = 'visible';
    window.setTimeout(checkCurrentAvailability, 0);
  }

  async function loadRoom() {
    const response = await fetch(accommodationsUrl, { credentials: 'same-origin', cache: 'no-store' });
    const result = await response.json();
    if (!response.ok || !result.success || !Array.isArray(result.accommodations)) {
      throw new Error(result.message || 'Published room details could not be loaded.');
    }
    const selected = result.accommodations.find((item) => item.slug === requestedSlug)
      || (!requestedSlug ? result.accommodations[0] : null);
    if (!selected) {
      throw new Error('This accommodation could not be found. Please return to the accommodations list.');
    }
    applyRoomDetails(selected);
  }

  async function checkCurrentAvailability() {
    if (!room) return;

    const requestId = ++availabilityRequest;
    const checkInValue = checkIn.input.value;
    const checkOutValue = checkOut.input.value;
    const adultsValue = Number(adults.input.value);
    const childrenValue = Number(children.input.value);
    const guestCount = adultsValue + childrenValue;
    bookingLink.setAttribute('aria-disabled', 'true');
    checkButton.disabled = false;
    checkButton.textContent = 'Check availability';
    message.classList.remove('is-error');

    if (!checkInValue || !checkOutValue || checkOutValue <= checkInValue) {
      showError('Choose a valid check-in and check-out date.');
      return;
    }
    if (guestCount > Number(room.max_guests)) {
      showError(`This room allows up to ${room.max_guests} guests.`);
      return;
    }

    const params = new URLSearchParams({
      check_in: checkInValue,
      check_out: checkOutValue,
      adults: String(adultsValue),
      children: String(childrenValue),
    });
    checkButton.disabled = true;
    checkButton.textContent = 'Updating availability…';
    message.textContent = 'Checking current availability…';
    try {
      const response = await fetch(`${availabilityUrl}?${params.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.availability_by_accommodation)) {
        throw new Error(result.message || 'Availability could not be checked.');
      }
      if (requestId !== availabilityRequest ||
          checkIn.input.value !== checkInValue ||
          checkOut.input.value !== checkOutValue ||
          Number(adults.input.value) !== adultsValue ||
          Number(children.input.value) !== childrenValue) return;

      const match = result.availability_by_accommodation.find((item) =>
        Number(item.accommodation?.id) === Number(room.id)
      );
      if (!match) {
        showError('This room is not available for the selected guest count.');
      } else if (match.availability_status === 'not_available') {
        showError('Not available for the selected dates.');
      } else if (match.availability_status === 'rates_not_configured') {
        showError('Rates are not configured for the selected dates.');
      } else if (match.availability_status === 'no_active_units') {
        showError('There are no active units for this accommodation.');
      } else if (match.availability_status === 'available') {
        message.textContent = `Available for ${match.nights} night(s) · ${match.available_units} unit(s) · ${money.format(match.nightly_subtotal_pesos)} room quote`;
        bookingLink.setAttribute('aria-disabled', 'false');
      } else {
        showError('Availability could not be confirmed. Please try again.');
      }
    } catch (error) {
      if (requestId === availabilityRequest) {
        showError(error.message);
        console.error('[Accommodation details] Availability check failed.', error);
      }
    } finally {
      if (requestId === availabilityRequest) {
        checkButton.disabled = false;
        checkButton.textContent = 'Check availability';
      }
    }
  }

  function scheduleAvailabilityCheck() {
    window.clearTimeout(availabilityTimer);
    availabilityTimer = window.setTimeout(checkCurrentAvailability, 300);
  }

  checkIn.input.addEventListener('change', () => {
    resetAvailability();
    if (!checkIn.input.value) {
      scheduleAvailabilityCheck();
      return;
    }
    const nextDay = new Date(`${checkIn.input.value}T00:00:00`);
    nextDay.setDate(nextDay.getDate() + 1);
    checkOut.input.min = localDateValue(nextDay);
    if (checkOut.input.value < checkOut.input.min) {
      checkOut.input.value = checkOut.input.min;
    }
    scheduleAvailabilityCheck();
  });
  [checkOut.input, adults.input, children.input].forEach((input) => {
    input.addEventListener('change', () => {
      resetAvailability();
      scheduleAvailabilityCheck();
    });
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    checkCurrentAvailability();
  });
  window.setInterval(() => {
    if (document.visibilityState === 'visible') checkCurrentAvailability();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkCurrentAvailability();
  });

  bookingLink.addEventListener('click', (event) => {
    if (bookingLink.getAttribute('aria-disabled') === 'true') {
      event.preventDefault();
      return;
    }
    sessionStorage.setItem('tp_booking_preferred_room', JSON.stringify({
      id: Number(room.id),
      slug: room.slug,
      name: room.name,
    }));
    sessionStorage.setItem('tp_booking_start_dates', JSON.stringify({
      check_in: checkIn.input.value,
      check_out: checkOut.input.value,
      adults: Number(adults.input.value),
      children: Number(children.input.value),
    }));
  });

  loadRoom().catch((error) => {
    const title = document.querySelector('.section-title');
    if (title) title.textContent = 'Accommodation not found';
    const header = title?.parentElement;
    header?.querySelector('div')?.remove();
    document.querySelector('.section-eyebrow')?.replaceChildren('ROOM DETAILS');
    const status = element('p', error.message);
    status.setAttribute('role', 'status');
    status.classList.add('is-error');
    header?.append(status);
    const gallery = document.querySelector('.details-gallery');
    if (gallery) gallery.hidden = true;
    const details = document.querySelector('.details-layout-grid');
    if (details) details.hidden = true;
    console.error('[Accommodation details]', error);
    main.style.visibility = 'visible';
  });
})();
