document.addEventListener('DOMContentLoaded', () => {
  const apiRoot = '../../../backend/api/';
  const bookingPath = '';
  const draftKey = 'tp_booking_draft';
  const quoteKey = 'tp_booking_quote';
  const referenceKey = 'tp_booking_reference';
  const dataKey = 'tp_booking_data';
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });

  function formatTime(value) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(value || ''));
    if (!match) return String(value || '');
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
  }

  function readStored(key, fallback = null) {
    try {
      const value = sessionStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      console.error('[Booking storage]', error);
      return fallback;
    }
  }

  function writeStored(key, value) {
    sessionStorage.setItem(key, JSON.stringify(value));
  }

  function readDraft() {
    return readStored(draftKey, {
      check_in: '',
      check_out: '',
      adults: 2,
      children: 0,
      check_in_time: '14:00',
      check_out_time: '11:00',
      accommodation_type_id: null,
      airport_transfer: false,
    });
  }

  async function request(url, options = {}) {
    const response = await fetch(apiRoot + url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      const error = new Error(result.message || 'The booking request could not be completed.');
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function displayDate(value) {
    if (!value) return '';
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('en-PH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Manila',
    }).format(new Date(year, month - 1, day));
  }

  function showMessage(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.style.color = isError ? '#b42318' : '';
  }

  function scheduleHoldWarning(reservation, payButton) {
    if (reservation.status !== 'pending_payment' ||
        reservation.payment_status === 'verified' ||
        !reservation.hold_expires_at) return;
    const holdTime = new Date(`${reservation.hold_expires_at.replace(' ', 'T')}Z`).getTime();
    const remaining = holdTime - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) return;
    window.setTimeout(() => {
      window.TrogonsToast.show({
        type: 'warning',
        title: 'Your room hold is about to expire',
        message: 'Finish payment soon to keep your selected room.',
        action: {
          label: 'Finish payment',
          onClick: () => payButton.focus(),
        },
      });
    }, Math.max(0, remaining - 120000));
  }

  function saveDraft(draft) {
    writeStored(draftKey, draft);
  }

  function clearPreviousBooking() {
    sessionStorage.removeItem(referenceKey);
    sessionStorage.removeItem(dataKey);
    sessionStorage.removeItem(quoteKey);
  }

  const draft = readDraft();

  const checkInInput = document.getElementById('booking-check-in');
  const checkOutInput = document.getElementById('booking-check-out');
  if (checkInInput && checkOutInput) {
    clearPreviousBooking();
    const homeDates = readStored('tp_booking_start_dates');
    if (homeDates) {
      draft.check_in = homeDates.check_in || draft.check_in;
      draft.check_out = homeDates.check_out || draft.check_out;
      draft.adults = Number(homeDates.adults || draft.adults);
      draft.children = Number(homeDates.children || 0);
      sessionStorage.removeItem('tp_booking_start_dates');
    }
    const today = new Date();
    const todayValue = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');
    checkInInput.min = todayValue;
    checkOutInput.min = todayValue;
    checkInInput.value = draft.check_in || '';
    checkOutInput.value = draft.check_out || '';

    const checkInTime = document.getElementById('select-checkin-time');
    const checkOutTime = document.getElementById('select-checkout-time');
    const adults = document.getElementById('select-adults');
    const children = document.getElementById('select-children');
    if (checkInTime) checkInTime.value = draft.check_in_time || '14:00';
    if (checkOutTime) checkOutTime.value = draft.check_out_time || '11:00';
    if (adults) adults.value = String(draft.adults || 2);
    if (children) children.value = String(draft.children || 0);

    const updateDateSummary = () => {
      const start = checkInInput.value;
      const end = checkOutInput.value;
      const dateSummary = document.getElementById('sidebar-date-range');
      const nightSummary = document.getElementById('sidebar-nights-count');
      const timeSummary = document.getElementById('sidebar-time-text');
      const guestSummary = document.getElementById('sidebar-guests-text');
      if (dateSummary) {
        dateSummary.textContent = start && end && end > start
          ? `${displayDate(start)} – ${displayDate(end)}`
          : 'Choose your dates';
      }
      if (nightSummary) {
        const nights = start && end && end > start
          ? Math.round((new Date(`${end}T00:00:00`) - new Date(`${start}T00:00:00`)) / 86400000)
          : 0;
        nightSummary.textContent = nights ? `${nights} night${nights === 1 ? '' : 's'} stay` : 'Night count will appear here';
      }
      if (timeSummary) {
        timeSummary.textContent = `In: ${formatTime(checkInTime?.value || '14:00')} · Out: ${formatTime(checkOutTime?.value || '11:00')}`;
      }
      if (guestSummary) {
        guestSummary.textContent = `${adults?.value || 2} adults, ${children?.value || 0} children`;
      }
    };

    const updateDraft = () => {
      draft.check_in = checkInInput.value;
      draft.check_out = checkOutInput.value;
      draft.check_in_time = checkInTime?.value || '14:00';
      draft.check_out_time = checkOutTime?.value || '11:00';
      draft.adults = Number(adults?.value || 2);
      draft.children = Number(children?.value || 0);
      draft.accommodation_type_id = null;
      saveDraft(draft);
      sessionStorage.removeItem(quoteKey);
      sessionStorage.removeItem(referenceKey);
      updateDateSummary();
    };
    [checkInInput, checkOutInput, checkInTime, checkOutTime, adults, children]
      .filter(Boolean)
      .forEach((input) => input.addEventListener('change', updateDraft));

    checkInInput.addEventListener('change', () => {
      checkOutInput.min = checkInInput.value || todayValue;
      if (checkOutInput.value && checkOutInput.value <= checkInInput.value) {
        checkOutInput.value = '';
        updateDraft();
      }
    });
    updateDateSummary();

    const continueButton = document.getElementById('booking-step1-continue');
    const message = document.getElementById('booking-availability-message');
    continueButton?.addEventListener('click', async (event) => {
      event.preventDefault();
      updateDraft();
      if (!draft.check_in || !draft.check_out || draft.check_out <= draft.check_in) {
        showMessage(message, 'Please choose a valid check-in and check-out date.', true);
        return;
      }
      continueButton.setAttribute('aria-disabled', 'true');
      showMessage(message, 'Checking live room availability and rates…');
      try {
        const query = new URLSearchParams({
          check_in: draft.check_in,
          check_out: draft.check_out,
          adults: String(draft.adults),
          children: String(draft.children),
        });
        const result = await request('public/availability.php?' + query.toString());
        if (!result.results.length) {
          const summary = result.availability_summary || {};
          const detail = summary.published_room_types === 0
            ? 'No room types have been published yet.'
            : summary.matching_room_types === 0
              ? 'No published room types fit that guest count.'
            : summary.missing_rate_room_types > 0
              ? 'Some room types do not have rates for every night. Ask the admin to complete the nightly rates.'
              : summary.unavailable_for_dates > 0
                ? 'All configured rooms are booked or blocked for those dates.'
                : 'No active room units are configured for those dates.';
          showMessage(message, `${detail} Please choose different dates or contact the property.`, true);
          roomList?.replaceChildren(message);
          if (roomList) roomList.hidden = false;
          return;
        }
        writeStored(quoteKey, result);
        window.location.href = bookingPath + 'step-2-select-room.html';
      } catch (error) {
        showMessage(message, error.message, true);
      } finally {
        continueButton.removeAttribute('aria-disabled');
      }
    });
  }

  const roomList = document.getElementById('booking-room-list');
  if (roomList) {
    const quote = readStored(quoteKey);
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.style.cssText = 'padding:1rem;color:#b42318;';
    if (!quote || !Array.isArray(quote.results)) {
      roomList.replaceChildren(message);
      message.textContent = 'Please choose dates and check availability in Step 1 first.';
      roomList.hidden = false;
    } else {
      let selectedId = Number(draft.accommodation_type_id);
      const rows = [];
      quote.results.forEach((result) => {
        const accommodation = result.accommodation;
        const card = document.createElement('article');
        card.className = 'accom-card-v2 booking-room-card';
        card.style.cssText = 'display:flex;flex-direction:row;align-items:stretch;border-radius:1.25rem;padding:1.25rem;gap:1.25rem;';
        card.dataset.accommodationId = String(accommodation.id);

        const image = document.createElement('img');
        if (typeof accommodation.cover_image === 'string' && accommodation.cover_image !== '') {
          const appRoot = new URL('../../../', window.location.href);
          const imageUrl = new URL(accommodation.cover_image, appRoot);
          if (imageUrl.origin === appRoot.origin && imageUrl.pathname.startsWith(appRoot.pathname)) {
            image.src = imageUrl.href;
            image.alt = accommodation.name;
            image.className = 'booking-room-image';
            image.style.cssText = 'width:38%;min-height:180px;object-fit:cover;border-radius:.75rem;';
            card.append(image);
          }
        }

        const body = document.createElement('div');
        body.className = 'accom-card-v2__body';
        body.style.cssText = 'flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:1rem;';
        const name = document.createElement('h3');
        name.className = 'accom-card-v2__title';
        name.textContent = accommodation.name;
        const description = document.createElement('p');
        description.textContent = accommodation.description || accommodation.category || '';
        const guests = document.createElement('p');
        guests.textContent = `Up to ${accommodation.max_guests} guests · ${result.available_units} available`;
        const price = document.createElement('p');
        price.textContent = `${money.format(result.nightly_subtotal_pesos / result.nights)} per night · ${result.nights} nights · ${money.format(result.nightly_subtotal_pesos)} room subtotal`;
        const select = document.createElement('button');
        select.type = 'button';
        select.className = 'btn btn-outline btn-sm';
        select.textContent = 'Select this room';
        select.addEventListener('click', () => {
          draft.accommodation_type_id = Number(accommodation.id);
          draft.room_name = accommodation.name;
          draft.room_image = accommodation.cover_image || '';
          draft.nightly_subtotal_pesos = result.nightly_subtotal_pesos;
          saveDraft(draft);
          updateSelectedRoom();
        });
        body.append(name, description, guests, price, select);
        card.append(body);
        rows.push(card);
      });
      roomList.replaceChildren(...rows);
      roomList.hidden = false;

      const dateSummary = document.getElementById('booking-step2-date-summary');
      const guestSummary = document.getElementById('booking-step2-guest-summary');
      if (dateSummary) {
        dateSummary.textContent = `${displayDate(quote.check_in)} – ${displayDate(quote.check_out)} (${quote.results[0]?.nights || 0} nights)`;
      }
      if (guestSummary) {
        guestSummary.textContent = `${quote.adults} adults, ${quote.children} children`;
      }

      function updateSelectedRoom() {
        const selected = rows.find((card) =>
          Number(card.dataset.accommodationId) === Number(draft.accommodation_type_id)
        );
        rows.forEach((card) => {
          const button = card.querySelector('button');
          const isSelected = card === selected;
          card.style.border = isSelected ? '2px solid var(--color-forest)' : '';
          button.className = isSelected ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm';
          button.textContent = isSelected ? 'Selected' : 'Select this room';
        });
        const record = quote.results.find((item) =>
          Number(item.accommodation.id) === Number(draft.accommodation_type_id)
        );
        const roomName = document.getElementById('itinerary-room-name');
        const calc = document.getElementById('itinerary-calc-text');
        const subtotal = document.getElementById('itinerary-total-price');
        const total = document.getElementById('itinerary-total-price-big');
        if (record) {
          if (roomName) roomName.textContent = record.accommodation.name;
          if (calc) calc.textContent = `${money.format(record.nightly_subtotal_pesos / record.nights)} × ${record.nights} nights`;
          if (subtotal) subtotal.textContent = money.format(record.nightly_subtotal_pesos);
          if (total) total.textContent = money.format(record.nightly_subtotal_pesos);
        }
      }
      const preferredRoom = readStored('tp_booking_preferred_room');
      sessionStorage.removeItem('tp_booking_preferred_room');
      const preferredId = Number(preferredRoom?.id);
      const roomIsListed = (id) => rows.some((card) => Number(card.dataset.accommodationId) === id);
      if ((!selectedId || !roomIsListed(selectedId)) && preferredId && roomIsListed(preferredId)) {
        selectedId = preferredId;
        draft.room_name = preferredRoom.name || draft.room_name;
      }
      if (selectedId && roomIsListed(selectedId)) {
        draft.accommodation_type_id = selectedId;
      } else {
        draft.accommodation_type_id = null;
      }
      updateSelectedRoom();
    }

    const continueButton = document.getElementById('booking-step2-continue');
    continueButton?.addEventListener('click', (event) => {
      event.preventDefault();
      if (!draft.accommodation_type_id) {
        showMessage(message, 'Select an available room before continuing.', true);
        if (!message.parentElement) roomList.prepend(message);
        return;
      }
      saveDraft(draft);
      window.location.href = bookingPath + 'step-3-guest-info.html';
    });
  }

  const guestContinue = document.getElementById('booking-step3-continue');
  if (guestContinue) {
    const firstNameInput = document.getElementById('guest-first-name');
    const lastNameInput = document.getElementById('guest-last-name');
    const emailInput = document.getElementById('guest-email');
    const phoneInput = document.getElementById('guest-phone');
    const countryInput = document.getElementById('guest-country');
    const birthInput = document.getElementById('guest-date-of-birth');
    const requestsInput = document.getElementById('guest-special-requests');
    const transferInput = document.getElementById('guest-airport-transfer');
    const termsInput = document.getElementById('booking-terms-accepted');
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.style.cssText = 'margin:.75rem 0;color:#b42318;';
    guestContinue.parentElement.insertBefore(message, guestContinue);

    const quote = readStored(quoteKey);
    const selected = quote?.results?.find((item) =>
      Number(item.accommodation.id) === Number(draft.accommodation_type_id)
    );
    if (!selected) {
      showMessage(message, 'Please select an available room in Step 2 first.', true);
      guestContinue.setAttribute('aria-disabled', 'true');
    } else {
      const roomName = document.getElementById('booking-summary-room-name');
      const dates = document.getElementById('booking-summary-dates');
      const guests = document.getElementById('booking-summary-guests');
      const subtotal = document.getElementById('booking-summary-subtotal');
      const transfer = document.getElementById('booking-summary-transfer');
      const total = document.getElementById('booking-summary-pre-tax-total');
      const transferLabel = document.getElementById('guest-transfer-price');
      const transferFee = quote.optional_charges?.airport_transfer_pesos || 0;
      const ecoRate = quote.optional_charges?.eco_levy_percent || 0;
      if (roomName) roomName.textContent = selected.accommodation.name;
      if (dates) dates.textContent = `${displayDate(quote.check_in)} – ${displayDate(quote.check_out)}`;
      if (guests) guests.textContent = `${quote.adults} adults, ${quote.children} children`;
      if (subtotal) subtotal.textContent = money.format(selected.nightly_subtotal_pesos);
      if (transferLabel) transferLabel.textContent = `+ ${money.format(transferFee)}`;
      const updateEstimate = () => {
        const transferAmount = transferInput?.checked ? transferFee : 0;
        const ecoLevy = Math.round((selected.nightly_subtotal_pesos + transferAmount) * ecoRate / 100);
        if (transfer) transfer.textContent = money.format(transferAmount);
        if (total) total.textContent = money.format(selected.nightly_subtotal_pesos + transferAmount + ecoLevy);
      };
      transferInput?.addEventListener('change', updateEstimate);
      updateEstimate();
      const times = document.getElementById('booking-guest-times');
      if (times) times.textContent = `Check-in: ${formatTime(draft.check_in_time)} · Check-out: ${formatTime(draft.check_out_time)}`;
    }

    window.requireBookingGuest?.().then((allowed) => {
      if (!allowed) return;
      const account = window.bookingUser || {};
      if (firstNameInput && !firstNameInput.value) firstNameInput.value = account.first_name || '';
      if (lastNameInput && !lastNameInput.value) lastNameInput.value = account.last_name || '';
      if (emailInput && !emailInput.value) emailInput.value = account.email || '';
      if (phoneInput && !phoneInput.value) phoneInput.value = account.phone || '';
      if (countryInput && !countryInput.value) countryInput.value = 'Philippines';
      if (firstNameInput) firstNameInput.value = firstNameInput.value || account.first_name || '';
      if (lastNameInput) lastNameInput.value = lastNameInput.value || account.last_name || '';
      if (emailInput) emailInput.value = emailInput.value || account.email || '';
      if (phoneInput) phoneInput.value = phoneInput.value || account.phone || '';
    }).catch((error) => {
      console.error('[Booking account check]', error);
      showMessage(message, 'Unable to verify your account. Reload this page and try again.', true);
    });

    guestContinue.addEventListener('click', async (event) => {
      event.preventDefault();
      if (guestContinue.dataset.submitting === 'true') return;
      if (!firstNameInput?.value.trim() || !lastNameInput?.value.trim() ||
          !emailInput?.value.trim() || !countryInput?.value ||
          !termsInput?.checked || !selected) {
        showMessage(message, 'Complete the required guest details and accept the cancellation policy.', true);
        return;
      }
      guestContinue.dataset.submitting = 'true';
      guestContinue.setAttribute('aria-disabled', 'true');
      showMessage(message, 'Saving your reservation and checking the final price…');
      const toastId = window.TrogonsToast.show({
        type: 'progress',
        title: 'Saving your reservation…',
        message: 'We are checking the final price and securing your room.',
      });
      try {
        const allowed = await window.requireBookingGuest();
        if (!allowed) {
          window.TrogonsToast.dismiss(toastId);
          return;
        }
        if (window.bookingCsrfToken) {
          const result = await request('customer/bookings.php', {
            method: 'POST',
            headers: { 'X-CSRF-Token': window.bookingCsrfToken },
            body: JSON.stringify({
              check_in: draft.check_in,
              check_out: draft.check_out,
              accommodation_type_id: Number(draft.accommodation_type_id),
              adults: Number(quote.adults),
              children: Number(quote.children),
              check_in_time: draft.check_in_time,
              check_out_time: draft.check_out_time,
              guest_first_name: firstNameInput.value.trim(),
              guest_last_name: lastNameInput.value.trim(),
              guest_email: emailInput.value.trim(),
              guest_phone: phoneInput.value.trim(),
              guest_country: countryInput.value,
              guest_date_of_birth: birthInput?.value || null,
              airport_transfer: Boolean(transferInput?.checked),
              special_requests: requestsInput?.value.trim() || '',
              terms_accepted: Boolean(termsInput.checked),
            }),
          });
          writeStored(referenceKey, result.reservation.reference);
          writeStored(dataKey, result.reservation);
          window.TrogonsToast.update(toastId, {
            type: 'success',
            title: 'Reservation saved',
            message: 'Your room is held while you review payment options.',
          });
          window.location.href = bookingPath + 'step-4-summary.html';
        } else {
          showMessage(message, 'Your login session has expired. Please sign in again.', true);
          window.TrogonsToast.update(toastId, {
            type: 'warning',
            title: 'Your session needs attention',
            message: 'Sign in again before continuing with your reservation.',
          });
        }
      } catch (error) {
        showMessage(message, error.message, true);
        window.TrogonsToast.update(toastId, {
          type: 'error',
          title: 'Reservation could not be saved',
          message: error.message,
        });
      } finally {
        delete guestContinue.dataset.submitting;
        guestContinue.removeAttribute('aria-disabled');
      }
    });
  }

  const payButton = document.getElementById('booking-pay-now');
  if (payButton) {
    const message = document.getElementById('booking-payment-message');
    const paymentChoices = [...document.querySelectorAll('[data-payment-choice]')];
    const providerChoices = [...document.querySelectorAll('[data-provider]')];
    const onlineOptions = document.getElementById('online-payment-options');
    const onlineNote = document.getElementById('online-payment-note');
    const cashNote = document.getElementById('cash-payment-note');
    let selectedPaymentChoice = 'online';
    let selectedProvider = 'gcash';
    let activePaymentProvider = 'PayMongo';
    const providerLabels = {
      card: 'Card',
      gcash: 'GCash',
      paymaya: 'Maya',
      grab_pay: 'GrabPay',
      shopeepay: 'ShopeePay',
    };
    const savedPaymentMethodChannel = {
      card_paymongo: 'card',
      gcash_paymongo: 'gcash',
      paymaya_paymongo: 'paymaya',
      grabpay_paymongo: 'grab_pay',
      shopeepay_paymongo: 'shopeepay',
      card_xendit: 'card',
      gcash_xendit: 'gcash',
    };
    let paymentSettingsReady = false;
    let savedPaymentMethod = '';

    function renderPaymentChoice() {
      paymentChoices.forEach((choice) => {
        const active = choice.dataset.paymentChoice === selectedPaymentChoice;
        choice.classList.toggle('is-active', active);
        choice.setAttribute('aria-pressed', String(active));
      });
      providerChoices.forEach((choice) => {
        const active = choice.dataset.provider === selectedProvider;
        choice.classList.toggle('is-active', active);
        choice.setAttribute('aria-pressed', String(active));
      });
      const onlineSelected = selectedPaymentChoice === 'online';
      onlineOptions.hidden = !onlineSelected;
      onlineNote.hidden = !onlineSelected;
      cashNote.hidden = onlineSelected;
      payButton.textContent = onlineSelected
        ? `Confirm & Pay with ${providerLabels[selectedProvider]} →`
        : 'Confirm Booking · Pay at Property →';
    }

    request('public/system-settings.php').then((result) => {
      const settings = result.settings;
      activePaymentProvider = settings.payment_provider === 'xendit' ? 'Xendit' : 'PayMongo';
      const onlinePaymentText = onlineNote?.querySelector('p');
      if (onlinePaymentText) {
        onlinePaymentText.textContent = `Pay the full reservation amount securely on ${activePaymentProvider}'s hosted checkout. After payment is verified, resort staff will review and confirm the booking. Complete payment within ${settings.booking_hold_minutes} minutes to keep the room hold active.`;
      }
      providerChoices.forEach((choice) => {
        choice.disabled = !settings.online_payments_ready ||
          (choice.dataset.provider === 'gcash' && !settings.gcash_enabled) ||
          (choice.dataset.provider === 'card' && !settings.card_enabled) ||
          (settings.payment_provider === 'xendit' &&
            !['gcash', 'card'].includes(choice.dataset.provider));
      });
      const existingProvider = savedPaymentMethodChannel[savedPaymentMethod];
      if (existingProvider) {
        const existingChoice = providerChoices.find((choice) => choice.dataset.provider === existingProvider);
        if (existingChoice) existingChoice.disabled = false;
      }
      const onlineChoice = paymentChoices.find((choice) => choice.dataset.paymentChoice === 'online');
      const anyAvailable = providerChoices.some((choice) => !choice.disabled);
      if (onlineChoice) onlineChoice.disabled = !anyAvailable;
      if (providerChoices.find((choice) => choice.dataset.provider === selectedProvider)?.disabled) {
        selectedProvider = providerChoices.find((choice) => !choice.disabled)?.dataset.provider || 'gcash';
      }
      paymentSettingsReady = true;
      renderPaymentChoice();
    }).catch((error) => {
      const onlineChoice = paymentChoices.find((choice) => choice.dataset.paymentChoice === 'online');
      if (onlineChoice) onlineChoice.disabled = true;
      providerChoices.forEach((choice) => { choice.disabled = true; });
      selectedPaymentChoice = 'cash_on_arrival';
      renderPaymentChoice();
      showMessage(message, 'Payment options could not be loaded. You may still choose pay at the property.', true);
      console.error('[Booking payment settings]', error);
    });

    paymentChoices.forEach((choice) => {
      choice.addEventListener('click', () => {
        selectedPaymentChoice = choice.dataset.paymentChoice;
        renderPaymentChoice();
      });
    });
    providerChoices.forEach((choice) => {
      choice.addEventListener('click', () => {
        selectedProvider = choice.dataset.provider;
        renderPaymentChoice();
      });
    });
    renderPaymentChoice();

    const reference = new URLSearchParams(window.location.search).get('reference') ||
      readStored(referenceKey);
    if (reference) writeStored(referenceKey, reference);
    if (!reference) {
      showMessage(message, 'No saved reservation was found. Please restart the booking.', true);
      payButton.disabled = true;
    } else {
      window.requireBookingGuest?.().then(async (allowed) => {
        if (!allowed) return;
        try {
          const result = await request('customer/bookings.php?reference=' + encodeURIComponent(reference));
          const reservation = result.reservation;
          scheduleHoldWarning(reservation, payButton);
          writeStored(dataKey, reservation);
          savedPaymentMethod = reservation.payment_method || '';
          if (reservation.payment_method === 'cash_on_arrival') {
            selectedPaymentChoice = 'cash_on_arrival';
          } else if (reservation.payment_method === 'card_paymongo') {
            selectedProvider = 'card';
          } else if (reservation.payment_method === 'paymaya_paymongo') {
            selectedProvider = 'paymaya';
          } else if (reservation.payment_method === 'gcash_paymongo') {
            selectedProvider = 'gcash';
          } else if (reservation.payment_method === 'grabpay_paymongo') {
            selectedProvider = 'grab_pay';
          } else if (reservation.payment_method === 'shopeepay_paymongo') {
            selectedProvider = 'shopeepay';
          } else if (reservation.payment_method === 'card_xendit') {
            selectedProvider = 'card';
          } else if (reservation.payment_method === 'gcash_xendit') {
            selectedProvider = 'gcash';
          }
          if (savedPaymentMethod && savedPaymentMethod !== 'cash_on_arrival') {
            const savedProviderMethod = savedPaymentMethodChannel[savedPaymentMethod];
            const savedChoice = providerChoices.find((choice) => choice.dataset.provider === savedProviderMethod);
            if (savedChoice) savedChoice.disabled = false;
          }
          renderPaymentChoice();
          const roomName = document.getElementById('booking-review-room-name');
          const guest = document.getElementById('booking-review-guest');
          const note = document.getElementById('booking-review-note');
          const subtotal = document.getElementById('booking-review-subtotal');
          const transfer = document.getElementById('booking-review-transfer');
          const levy = document.getElementById('booking-review-eco-levy');
          const total = document.getElementById('booking-review-grand-total');
          const priceLine = document.getElementById('booking-review-price-line');
          const image = document.getElementById('booking-review-room-image');
          if (roomName) roomName.textContent = reservation.room_name_snapshot;
          if (guest) guest.textContent = `Primary guest: ${reservation.guest_first_name} ${reservation.guest_last_name} (${reservation.guest_email})`;
          if (note) note.textContent = reservation.special_requests || 'No special requests added.';
          if (subtotal) subtotal.textContent = money.format(reservation.nightly_subtotal_pesos);
          if (transfer) transfer.textContent = money.format(reservation.airport_transfer_pesos);
          if (levy) levy.textContent = money.format(reservation.eco_levy_pesos);
          if (total) total.textContent = money.format(reservation.total_pesos);
          if (priceLine) {
            const nights = Math.round(
              (new Date(`${reservation.check_out}T00:00:00`) - new Date(`${reservation.check_in}T00:00:00`)) /
              86400000
            );
            priceLine.textContent = `Room subtotal · ${nights} nights`;
          }
          if (image) {
            const appRoot = new URL('../../../', window.location.href);
            const imageDirectory = new URL('assets/images/', appRoot).pathname;
            const imageCandidates = [draft.room_image, reservation.room_cover_image]
              .filter((candidate) => typeof candidate === 'string' && candidate.trim() !== '');
            let imageUrl = null;
            for (const candidate of imageCandidates) {
              try {
                const candidateUrl = new URL(candidate, appRoot);
                if (candidateUrl.origin === appRoot.origin &&
                    candidateUrl.pathname.startsWith(imageDirectory)) {
                  imageUrl = candidateUrl;
                  break;
                }
              } catch (error) {
                if (!(error instanceof TypeError)) throw error;
              }
            }
            if (imageUrl) {
              image.hidden = false;
              image.src = imageUrl.href;
              image.alt = reservation.room_name_snapshot;
              image.addEventListener('error', () => { image.hidden = true; }, { once: true });
            } else {
              image.removeAttribute('src');
              image.alt = '';
              image.hidden = true;
            }
          }
          if (reservation.status === 'pending_confirmation') {
            payButton.disabled = true;
            if (reservation.payment_method === 'cash_on_arrival') {
              payButton.textContent = 'Awaiting admin approval';
              showMessage(message, 'Your booking request is waiting for admin approval. Payment is due at the property only if approved.');
            } else {
              payButton.textContent = 'Payment received · Awaiting approval';
              showMessage(message, 'Your payment was verified. The resort team will review and confirm your booking.');
            }
          } else if (reservation.status === 'confirmed' && reservation.payment_method === 'cash_on_arrival') {
            payButton.disabled = true;
            payButton.textContent = 'Booking Confirmed';
            showMessage(message, 'Your reservation is confirmed. Payment is due at the property.');
          } else if (reservation.status === 'confirmed') {
            payButton.disabled = true;
            payButton.textContent = 'Payment received';
            showMessage(message, 'Your reservation is confirmed and the payment was received.');
          } else if (reservation.payment_status === 'verified') {
            payButton.disabled = true;
            const paymentProvider = reservation.payment_method?.endsWith('_xendit') ? 'Xendit' : 'PayMongo';
            showMessage(message, `${paymentProvider} received your payment. The reservation needs a manual review; contact the resort with your booking reference.`, true);
          } else if (reservation.status !== 'pending_payment') {
            payButton.disabled = true;
            const paymentProvider = reservation.payment_method?.endsWith('_xendit') ? 'Xendit' : 'PayMongo';
            showMessage(
              message,
              reservation.payment_status === 'verified'
                ? `${paymentProvider} received payment after the hold expired. Contact the resort for assistance.`
                : 'This reservation is no longer payable. Please start a new booking.',
              true
            );
          }
        } catch (error) {
          showMessage(message, error.message, true);
          if (error.status === 404) payButton.disabled = true;
        }
      }).catch((error) => {
        console.error('[Booking account check]', error);
        showMessage(message, 'Unable to verify your account. Reload this page and try again.', true);
      });

      payButton.addEventListener('click', async () => {
        payButton.disabled = true;
        const method = selectedPaymentChoice === 'cash_on_arrival'
          ? 'cash_on_arrival'
          : selectedProvider;
        if (method !== 'cash_on_arrival' && (!paymentSettingsReady ||
            (providerChoices.find((choice) => choice.dataset.provider === method)?.disabled &&
             savedPaymentMethodChannel[savedPaymentMethod] !== method))) {
          showMessage(message, 'That online payment method is unavailable. Choose another method or pay at the property.', true);
          window.TrogonsToast.show({
            type: 'warning',
            title: 'Payment method unavailable',
            message: 'Choose another payment option or pay at the property.',
          });
          payButton.disabled = false;
          return;
        }
        showMessage(message, method === 'cash_on_arrival'
          ? 'Sending your booking request for admin approval…'
          : `Preparing secure ${providerLabels[method]} checkout…`);
        const toastId = window.TrogonsToast.show({
          type: 'progress',
          title: method === 'cash_on_arrival' ? 'Submitting booking request…' : 'Preparing secure payment…',
          message: 'Please wait while we securely process your request.',
        });
        try {
          const allowed = await window.requireBookingGuest();
          if (!allowed) {
            window.TrogonsToast.dismiss(toastId);
            return;
          }
          const result = await request('customer/booking-payment.php', {
            method: 'POST',
            headers: { 'X-CSRF-Token': window.bookingCsrfToken || '' },
            body: JSON.stringify({ reference, payment_method: method }),
          });
          if (result.awaiting_approval) {
            window.TrogonsToast.update(toastId, {
              type: 'progress',
              title: 'Booking request submitted',
              message: 'The admin will review the room and dates before confirming. Payment is due at the property if approved.',
            });
            window.location.href = bookingPath + 'step-5-confirmation.html?reference=' + encodeURIComponent(reference);
            return;
          }
          if (result.confirmed) {
            window.TrogonsToast.update(toastId, {
              type: 'success',
              title: 'Reservation confirmed',
              message: 'Your booking is confirmed. Opening your confirmation…',
            });
            window.location.href = bookingPath + 'step-5-confirmation.html?reference=' + encodeURIComponent(reference);
            return;
          }
          if (result.paid) {
            window.TrogonsToast.update(toastId, {
              type: 'success',
              title: 'Payment received',
              message: 'Opening your reservation confirmation…',
            });
            window.location.href = bookingPath + 'step-5-confirmation.html?reference=' + encodeURIComponent(reference);
            return;
          }
          window.TrogonsToast.update(toastId, {
            type: 'success',
            title: 'Secure checkout ready',
            message: 'Continue on the payment provider’s secure page.',
          });
          window.location.href = result.checkout_url;
        } catch (error) {
          showMessage(message, error.message, true);
          window.TrogonsToast.update(toastId, {
            type: 'error',
            title: 'Payment could not be started',
            message: error.message,
          });
          payButton.disabled = false;
        }
      });
    }
  }

  const confirmationTitle = document.getElementById('booking-confirmation-title');
  if (confirmationTitle) {
    const reference = new URLSearchParams(window.location.search).get('reference') ||
      readStored(referenceKey);
    const status = document.getElementById('booking-confirmation-status');
    const message = document.getElementById('booking-confirmation-message');
    const printButton = document.getElementById('booking-print-receipt');
    let confirmationToastId = null;
    function showConfirmationToast(type, options) {
      const stateKey = `tp_booking-toast:${reference}:${type}`;
      if (type !== 'progress' && sessionStorage.getItem(stateKey)) {
        if (confirmationToastId) window.TrogonsToast.dismiss(confirmationToastId);
        confirmationToastId = null;
        return;
      }
      const notification = { ...options, type };
      if (confirmationToastId && window.TrogonsToast.update(confirmationToastId, notification)) {
        if (type !== 'progress') {
          sessionStorage.setItem(stateKey, '1');
          confirmationToastId = null;
        }
        return;
      }
      confirmationToastId = window.TrogonsToast.show(notification);
      if (type !== 'progress') {
        sessionStorage.setItem(stateKey, '1');
        confirmationToastId = null;
      }
    }
    if (!reference) {
      confirmationTitle.textContent = 'Reservation not found';
      showMessage(message, 'No reservation reference was provided. Please start a new booking.', true);
      window.TrogonsToast.show({
        type: 'error',
        title: 'Reservation not found',
        message: 'No booking reference was provided. Please start a new reservation.',
      });
    } else {
      writeStored(referenceKey, reference);
      let attempts = 0;
      let localVerificationAttempts = 0;
      const refresh = async () => {
        try {
          let result = await request('customer/bookings.php?reference=' + encodeURIComponent(reference));
          let reservation = result.reservation;
          const paymentProvider = reservation.payment_method?.endsWith('_xendit') ? 'Xendit' : 'PayMongo';
          if (reservation.test_payment_verification_available &&
              reservation.payment_method !== 'cash_on_arrival' &&
              ['pending_payment', 'expired'].includes(reservation.status) &&
              reservation.payment_status !== 'verified' &&
              localVerificationAttempts < 6) {
            localVerificationAttempts += 1;
            try {
              const verification = await request('customer/verify-checkout-payment.php', {
                method: 'POST',
                headers: { 'X-CSRF-Token': window.bookingCsrfToken || '' },
                body: JSON.stringify({ reference }),
              });
              if (verification.paid) {
                result = await request('customer/bookings.php?reference=' + encodeURIComponent(reference));
                reservation = result.reservation;
              }
            } catch (verificationError) {
              console.warn('[Booking payment verification]', verificationError);
            }
          }
          writeStored(dataKey, reservation);
          if (printButton) printButton.disabled = !reservation.booking_reference;
          const referenceElement = document.getElementById('booking-confirmation-reference');
          const messageLink = document.getElementById('booking-confirmation-message-link');
          const room = document.getElementById('booking-confirmation-room');
          const checkIn = document.getElementById('booking-confirmation-check-in');
          const checkOut = document.getElementById('booking-confirmation-check-out');
          const guests = document.getElementById('booking-confirmation-guests');
          const total = document.getElementById('booking-confirmation-total');
          const foodOrderAction = document.getElementById('booking-food-order-action');
          const foodOrderHeading = document.getElementById('booking-food-order-heading');
          const foodOrderDescription = document.getElementById('booking-food-order-description');
          if (referenceElement) referenceElement.textContent = reservation.booking_reference;
          if (messageLink) {
            messageLink.href = `../../customer/messages/messages.html?reference=${encodeURIComponent(reservation.booking_reference)}`;
          }
          if (room) room.textContent = `${reservation.room_name_snapshot}${reservation.unit_code_snapshot ? ` · ${reservation.unit_code_snapshot}` : ''}`;
          if (checkIn) checkIn.textContent = `Check-in: ${displayDate(reservation.check_in)} · ${formatTime(reservation.check_in_time)}`;
          if (checkOut) checkOut.textContent = `Check-out: ${displayDate(reservation.check_out)} · ${formatTime(reservation.check_out_time)}`;
          if (guests) guests.textContent = `Guests: ${reservation.adult_count} adults, ${reservation.child_count} children`;
          if (total) total.textContent = money.format(reservation.total_pesos);
          if (foodOrderAction) {
            const canOrderFood = ['pending_confirmation', 'confirmed', 'checked_in'].includes(reservation.status);
            foodOrderAction.href = `../menu/menu.html?reservation_reference=${encodeURIComponent(reservation.booking_reference)}`;
            foodOrderAction.hidden = !canOrderFood;
            if (reservation.status === 'pending_confirmation') {
              if (foodOrderHeading) foodOrderHeading.textContent = 'Would you like food with this booking request?';
              if (foodOrderDescription) {
                foodOrderDescription.textContent = 'Your room request is awaiting approval. Food checkout is separate, and the order will be linked to this request. You can skip it.';
              }
            } else {
              if (foodOrderHeading) foodOrderHeading.textContent = 'Would you like food during your stay?';
              if (foodOrderDescription) {
                foodOrderDescription.textContent = 'Order from the menu for this room booking. Food checkout and payment are separate, and you can skip this anytime.';
              }
            }
          }

          if (reservation.status === 'confirmed') {
            confirmationTitle.textContent = 'Booking confirmed!';
            if (reservation.payment_method === 'cash_on_arrival') {
              showMessage(message, `Thank you, ${reservation.guest_first_name}. Your reservation is confirmed. Payment of ${money.format(reservation.total_pesos)} is due at the property.`);
              showMessage(status, 'Reservation confirmed · Payment due at property');
            } else {
              showMessage(message, `Thank you, ${reservation.guest_first_name}. Your payment was verified. A receipt will be sent to ${reservation.guest_email}.`);
              showMessage(status, 'Payment verified · Reservation confirmed');
            }
            showConfirmationToast('success', {
              title: 'Reservation confirmed',
              message: `Your stay at Trogon's Perch is confirmed${reservation.payment_method === 'cash_on_arrival' ? '.' : ' and payment was received.'}`,
              action: {
                label: 'View reservation',
                href: `../../customer/reservations/reservations.html?reference=${encodeURIComponent(reservation.booking_reference)}`,
              },
            });
            return;
          }
          if (reservation.status === 'pending_confirmation') {
            if (reservation.payment_method === 'cash_on_arrival') {
              confirmationTitle.textContent = 'Booking request · awaiting approval';
              showMessage(message, `Thank you, ${reservation.guest_first_name}. Your request is waiting for admin review. Payment of ${money.format(reservation.total_pesos)} is due at the property only if approved.`);
              showMessage(status, 'Awaiting admin approval · Payment due at property if approved');
              showConfirmationToast('progress', {
                title: 'Booking request · awaiting approval',
                message: 'The room is held while the admin reviews your request. No payment has been collected yet.',
              });
            } else {
              confirmationTitle.textContent = 'Payment received · awaiting confirmation';
              showMessage(message, 'Thank you. Your payment is verified and the room is held while resort staff reviews and confirms your booking.');
              showMessage(status, 'Payment verified · Awaiting admin approval');
              showConfirmationToast('progress', {
                title: 'Payment received · awaiting confirmation',
                message: 'Your room is held while the resort team reviews your paid booking.',
              });
            }
            attempts += 1;
            if (attempts < 30) window.setTimeout(refresh, 10000);
            return;
          }
          if (reservation.payment_status === 'verified') {
            confirmationTitle.textContent = 'Payment needs assistance';
            showMessage(message, `${paymentProvider} received your payment, but the reservation could not be confirmed automatically. Contact the resort with your booking reference.`, true);
            showMessage(status, reservation.payment_note || 'Payment received · Reservation requires review');
            showConfirmationToast('error', {
              title: 'Payment needs assistance',
              message: 'Your payment was received, but the reservation needs staff review.',
            });
            return;
          }
          if (reservation.payment_status === 'failed') {
            const failureMessage = reservation.payment_note ||
              'Your payment could not be completed. Try again or choose another payment method.';
            confirmationTitle.textContent = 'Payment could not be completed';
            showMessage(message, failureMessage, true);
            showMessage(status, 'Payment not confirmed');
            showConfirmationToast('error', {
              title: 'Payment could not be completed',
              message: failureMessage,
              action: reservation.status === 'pending_payment'
                ? {
                    label: 'Try another method',
                    href: `step-4-summary.html?reference=${encodeURIComponent(reservation.booking_reference)}`,
                  }
                : { label: 'Start a new booking', href: 'step-1-dates.html' },
            });
            return;
          }
          if (reservation.status === 'expired') {
            if (reservation.payment_status === 'verified') {
              confirmationTitle.textContent = 'Payment needs assistance';
              showMessage(message, `${paymentProvider} received your payment after the reservation hold expired. Contact the resort with your booking reference for assistance.`, true);
              showMessage(status, 'Payment received · Reservation requires review');
              showConfirmationToast('error', {
                title: 'Payment needs assistance',
                message: 'Your payment was received after the room hold expired. Contact the resort for help.',
              });
            } else {
              confirmationTitle.textContent = 'Reservation hold expired';
              showMessage(message, 'The reservation was not paid within the hold period. Please start a new booking.', true);
              showMessage(status, 'Payment not confirmed');
              showConfirmationToast('error', {
                title: 'Reservation hold expired',
                message: 'Payment was not confirmed before the room hold expired. Please start a new booking.',
                action: { label: 'Start a new booking', href: 'step-1-dates.html' },
              });
            }
            return;
          }
          confirmationTitle.textContent = 'Payment processing';
          showMessage(message, `We are waiting for ${paymentProvider} to verify your payment. Do not pay again while this status is pending.`);
          showMessage(status, `Pending ${paymentProvider} verification`);
          showConfirmationToast('progress', {
            title: 'Payment is being verified…',
            message: `We are waiting for ${paymentProvider} to confirm your payment.`,
          });
          attempts += 1;
          if (attempts < 18) window.setTimeout(refresh, 5000);
        } catch (error) {
          confirmationTitle.textContent = 'Unable to load reservation';
          showMessage(message, error.message, true);
          showMessage(status, 'Could not verify reservation status');
          showConfirmationToast('error', {
            title: 'Could not verify your reservation',
            message: error.message,
          });
        }
      };
      window.requireBookingGuest?.().then((allowed) => {
        if (allowed) return refresh();
      }).catch((error) => {
        confirmationTitle.textContent = 'Unable to verify account';
        showMessage(message, error.message, true);
      });
    }
  }
});
