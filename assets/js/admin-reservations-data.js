(() => {
  const endpoint = '../../../backend/api/admin/reservations.php';
  const pageSize = 25;
  const state = document.getElementById('admin-reservations-state');
  const tbody = document.getElementById('admin-reservations-rows');
  const pagination = document.getElementById('admin-reservations-pagination');
  const statusFilter = document.getElementById('reservation-status');
  const channelFilter = document.getElementById('reservation-channel');
  const searchInput = document.getElementById('reservation-search');
  const bookingDialog = document.getElementById('front-desk-reservation-dialog');
  const bookingForm = document.getElementById('front-desk-reservation-form');
  const bookingSubmit = document.getElementById('front-desk-booking-submit');
  const bookingAvailability = document.getElementById('front-desk-availability-state');
  const accommodationSelect = document.getElementById('fd-accommodation');
  const paymentCollected = document.getElementById('fd-payment-collected');
  const paymentReferenceWrap = document.getElementById('fd-payment-reference-wrap');
  const checkInInput = document.getElementById('fd-check-in');
  const checkOutInput = document.getElementById('fd-check-out');
  const adultsInput = document.getElementById('fd-adults');
  const childrenInput = document.getElementById('fd-children');
  const availabilityEndpoint = '../../../backend/api/public/availability.php';
  const date = new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  });
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  let page = 1;
  let searchTimer;
  let availabilityTimer;
  let availabilityRequest = 0;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    })[character]);
  }

  function formatStatus(status) {
    return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function initializeFilterDropdown(select, containerId, triggerId, currentId, optionsId) {
    const container = document.getElementById(containerId);
    const trigger = document.getElementById(triggerId);
    const current = document.getElementById(currentId);
    const options = document.getElementById(optionsId);
    if (!select || !container || !trigger || !current || !options) return;

    function sync() {
      const selected = select.selectedOptions[0];
      if (!selected) return;
      current.textContent = selected.textContent;
      options.querySelectorAll('[role="option"]').forEach((option) => {
        option.setAttribute('aria-selected', String(option.dataset.value === select.value));
      });
    }

    function close(restoreFocus = false) {
      options.hidden = true;
      options.classList.remove('is-above');
      options.style.maxHeight = '';
      options.style.top = '';
      options.style.left = '';
      options.style.width = '';
      trigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus) trigger.focus();
    }

    function open() {
      options.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      const rect = trigger.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight = document.documentElement.clientHeight;
      const spaceBelow = viewportHeight - rect.bottom;
      const spaceAbove = rect.top;
      const desiredHeight = Math.min(320, options.scrollHeight);
      const openAbove = spaceBelow < desiredHeight + 12 && spaceAbove > spaceBelow;
      const availableSpace = (openAbove ? spaceAbove : spaceBelow) - 12;
      options.classList.toggle('is-above', openAbove);
      options.style.maxHeight = `${Math.max(80, Math.min(320, availableSpace))}px`;
      const width = Math.min(rect.width, viewportWidth - 16);
      options.style.width = `${width}px`;
      options.style.left = `${Math.max(8, Math.min(rect.left, viewportWidth - width - 8))}px`;
      const menuHeight = options.getBoundingClientRect().height;
      const preferredTop = openAbove ? rect.top - menuHeight - 6 : rect.bottom + 6;
      options.style.top =
        `${Math.max(6, Math.min(preferredTop, viewportHeight - menuHeight - 6))}px`;
      sync();
      (options.querySelector('[aria-selected="true"]') || options.querySelector('[role="option"]'))?.focus();
    }

    function choose(value) {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      close(true);
    }

    Array.from(select.options).forEach((option, index) => {
      const item = document.createElement('button');
      item.id = `${select.id}-option-${index}`;
      item.type = 'button';
      item.className = 'res-filter-dropdown__option';
      item.setAttribute('role', 'option');
      item.dataset.value = option.value;
      item.textContent = option.textContent;
      options.append(item);
    });
    sync();
    trigger.addEventListener('click', () => {
      if (options.hidden) open();
      else close();
    });
    trigger.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      open();
    });
    options.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const option = event.target.closest('[role="option"]');
      if (option && options.contains(option)) choose(option.dataset.value);
    });
    options.addEventListener('keydown', (event) => {
      const items = Array.from(options.querySelectorAll('[role="option"]'));
      const index = items.indexOf(document.activeElement);
      let nextIndex = index;
      if (event.key === 'ArrowDown') nextIndex = Math.min(index + 1, items.length - 1);
      else if (event.key === 'ArrowUp') nextIndex = Math.max(index - 1, 0);
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = items.length - 1;
      else if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
        return;
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (index >= 0) choose(items[index].dataset.value);
        return;
      } else return;
      event.preventDefault();
      items[nextIndex]?.focus();
    });
    select.addEventListener('change', sync);
    container.addEventListener('focusout', (event) => {
      if (!container.contains(event.relatedTarget)) close();
    });
    document.addEventListener('pointerdown', (event) => {
      if (!container.contains(event.target)) close();
    });
    window.addEventListener('resize', () => close());
    window.addEventListener('scroll', () => close());
  }

  initializeFilterDropdown(
    channelFilter,
    'reservation-channel-filter',
    'reservation-channel-trigger',
    'reservation-channel-current',
    'reservation-channel-options'
  );
  initializeFilterDropdown(
    statusFilter,
    'reservation-status-filter',
    'reservation-status-trigger',
    'reservation-status-current',
    'reservation-status-options'
  );

  async function load() {
    if (!tbody) return;
    state.textContent = 'Loading reservations…';
    state.classList.remove('is-error');
    const params = new URLSearchParams({
      page,
      page_size: pageSize,
      status: statusFilter.value,
      booking_channel: channelFilter.value,
      search: searchInput.value.trim(),
    });

    try {
      const response = await fetch(`${endpoint}?${params}`, { credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Could not load reservations.');
      renderCounts(data.status_counts);
      renderRows(data.reservations);
      renderPagination(data.pagination);
      state.textContent = data.pagination.total
        ? `${data.pagination.total} reservation record(s) · live database data`
        : 'No reservation records match the selected filters.';
    } catch (error) {
      tbody.replaceChildren();
      pagination.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin Reservations]', error);
    }
  }

  function renderCounts(counts) {
    const container = document.getElementById('reservation-status-counts');
    if (!container) return;
    const options = [
      ['All', '', Object.values(counts).reduce((sum, count) => sum + count, 0)],
      ['Pending', 'pending_payment', counts.pending_payment],
      ['Awaiting admin approval', 'pending_confirmation', counts.pending_confirmation],
      ['Confirmed', 'confirmed', counts.confirmed],
      ['Checked in', 'checked_in', counts.checked_in],
      ['Completed', 'completed', counts.completed],
      ['Cancelled', 'cancelled', counts.cancelled],
      ['Expired', 'expired', counts.expired],
    ];
    container.replaceChildren();
    options.forEach(([label, status, count]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `res-chip${statusFilter.value === status ? ' active' : ''}`;
      button.textContent = `${label} ${count}`;
      button.setAttribute('aria-pressed', String(statusFilter.value === status));
      button.addEventListener('click', () => {
        statusFilter.value = status;
        statusFilter.dispatchEvent(new Event('change', { bubbles: true }));
      });
      container.append(button);
    });
  }

  function renderRows(reservations) {
    tbody.replaceChildren();
    if (!reservations.length) {
      const row = document.createElement('tr');
      row.innerHTML = '<td class="data-empty" colspan="12">No reservation records found.</td>';
      tbody.append(row);
      return;
    }
    reservations.forEach((reservation) => {
      const nights = Math.round(
        (new Date(`${reservation.check_out}T00:00:00Z`) - new Date(`${reservation.check_in}T00:00:00Z`)) / 86400000
      );
      const row = document.createElement('tr');
      const referenceCell = document.createElement('td');
      const referenceLink = document.createElement('a');
      referenceLink.href = `detail.html?reference=${encodeURIComponent(reservation.booking_reference)}`;
      referenceLink.textContent = reservation.booking_reference;
      referenceCell.append(referenceLink);
      row.append(referenceCell);
      const channelCell = document.createElement('td');
      channelCell.textContent = reservation.booking_channel === 'front_desk' ? 'Front desk' : 'Online';
      row.append(channelCell);
      row.insertAdjacentHTML('beforeend', `
        <td>${escapeHtml(`${reservation.guest_first_name} ${reservation.guest_last_name}`)}<small>${escapeHtml(reservation.guest_email)}</small></td>
        <td>${escapeHtml(reservation.room_name_snapshot)}<small>${escapeHtml(reservation.unit_code_snapshot)}</small></td>
        <td>${date.format(new Date(`${reservation.check_in}T12:00:00+08:00`))}</td>
        <td>${date.format(new Date(`${reservation.check_out}T12:00:00+08:00`))}</td>
        <td>${nights}</td>
        <td>${reservation.adult_count + reservation.child_count}</td>
        <td>${escapeHtml(formatStatus(reservation.status))}</td>
        <td>${money.format(reservation.total_pesos)}</td>
        <td>${money.format(reservation.net_paid_pesos)}</td>
      `);
      const actionsCell = document.createElement('td');
      const actions = document.createElement('div');
      actions.className = 'res-row-actions';
      const manageLink = document.createElement('a');
      manageLink.className = 'admin-button button-outline button-sm';
      manageLink.href = `detail.html?reference=${encodeURIComponent(reservation.booking_reference)}`;
      manageLink.textContent = 'Manage';
      manageLink.setAttribute('aria-label', `Manage reservation ${reservation.booking_reference}`);
      actions.append(manageLink);

      if (reservation.status === 'pending_confirmation') {
        const approveButton = document.createElement('button');
        approveButton.type = 'button';
        approveButton.className = 'admin-button button-primary button-sm';
        approveButton.textContent = 'Approve';
        approveButton.setAttribute('aria-label', `Approve reservation ${reservation.booking_reference}`);
        approveButton.addEventListener('click', () => updateReservationStatus(reservation, 'confirmed'));
        actions.append(approveButton);
      }

      if (['pending_confirmation', 'confirmed'].includes(reservation.status)) {
        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'admin-button button-sm res-cancel-button';
        cancelButton.textContent = 'Cancel';
        cancelButton.setAttribute('aria-label', `Cancel reservation ${reservation.booking_reference}`);
        cancelButton.addEventListener('click', () => updateReservationStatus(reservation, 'cancelled'));
        actions.append(cancelButton);
      }
      actionsCell.append(actions);
      row.append(actionsCell);
      tbody.append(row);
    });
  }

  async function updateReservationStatus(reservation, status) {
    const isApproval = status === 'confirmed';
    const actionLabel = isApproval ? 'approve' : 'cancel';
    const warning = isApproval
      ? 'Approve only after checking the assigned room, dates, and payment method.'
      : 'This keeps the reservation and payment history for records. Any received online payment must be refunded separately.';
    if (!window.confirm(`${actionLabel === 'approve' ? 'Approve' : 'Cancel'} reservation ${reservation.booking_reference}?\n\n${warning}`)) {
      return;
    }

    const reason = window.prompt(
      `Enter the reason for ${actionLabel}:`,
      isApproval ? 'Room and booking details reviewed by admin' : 'Cancelled by admin'
    );
    if (reason === null) return;
    if (!reason.trim()) {
      window.TrogonsToast.show({
        type: 'warning',
        title: 'Reason required',
        message: 'Enter a reason so the reservation history stays complete.',
      });
      return;
    }

    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
        },
        body: JSON.stringify({
          reference: reservation.booking_reference,
          status,
          reason: reason.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || `Could not ${actionLabel} this reservation.`);
      }
      window.TrogonsToast.show({
        type: 'success',
        title: isApproval ? 'Reservation approved' : 'Reservation cancelled',
        message: result.message,
      });
      await load();
    } catch (error) {
      window.TrogonsToast.show({
        type: 'error',
        title: `Could not ${actionLabel} reservation`,
        message: error.message,
      });
      console.error('[Admin Reservation Action]', error);
    }
  }

  function renderPagination(details) {
    pagination.replaceChildren();
    const first = details.total ? (details.page - 1) * details.page_size + 1 : 0;
    const last = Math.min(details.page * details.page_size, details.total);
    const summary = document.createElement('span');
    summary.textContent = `Showing ${first}–${last} of ${details.total}`;
    const controls = document.createElement('div');
    controls.className = 'pag-btns';
    controls.append(
      pageButton('Previous', details.page > 1, () => { page -= 1; load(); }),
      pageButton(`Page ${details.page} of ${Math.max(details.pages, 1)}`, false),
      pageButton('Next', details.page < details.pages, () => { page += 1; load(); })
    );
    pagination.append(summary, controls);
  }

  function pageButton(label, enabled, onClick) {
    const button = document.createElement('button');
    button.className = 'pag-btn';
    button.type = 'button';
    button.textContent = label;
    button.disabled = !enabled;
    if (enabled) button.addEventListener('click', onClick);
    return button;
  }

  statusFilter?.addEventListener('change', () => {
    page = 1;
    load();
  });
  channelFilter?.addEventListener('change', () => {
    page = 1;
    load();
  });
  searchInput?.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      page = 1;
      load();
    }, 250);
  });

  function manilaDateValue(offsetDays = 0) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date()).map((part) => [part.type, part.value])
    );
    return new Date(Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day) + offsetDays
    )).toISOString().slice(0, 10);
  }

  function setAvailabilityMessage(message, isError = false) {
    bookingAvailability.textContent = message;
    bookingAvailability.classList.toggle('is-error', isError);
  }

  async function loadAvailableRooms() {
    const requestId = ++availabilityRequest;
    const checkIn = checkInInput.value;
    const checkOut = checkOutInput.value;
    const adults = Number(adultsInput.value);
    const children = Number(childrenInput.value);
    accommodationSelect.replaceChildren(new Option('Loading availability…', ''));
    accommodationSelect.disabled = true;

    if (!checkIn || !checkOut || checkOut <= checkIn || adults < 1 || children < 0) {
      accommodationSelect.replaceChildren(new Option('Choose valid dates and guest counts', ''));
      setAvailabilityMessage('Select valid stay dates and guest counts to check room availability.', true);
      return;
    }

    const params = new URLSearchParams({ check_in: checkIn, check_out: checkOut, adults, children });
    try {
      const response = await fetch(`${availabilityEndpoint}?${params}`, { credentials: 'same-origin' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not load room availability.');
      if (requestId !== availabilityRequest) return;

      accommodationSelect.replaceChildren(new Option('Choose an available accommodation', ''));
      result.results.forEach((room) => {
        const option = new Option(
          `${room.accommodation.name} · ${room.available_units} available · ${money.format(room.nightly_subtotal_pesos)} room subtotal`,
          String(room.accommodation.id)
        );
        accommodationSelect.append(option);
      });
      accommodationSelect.disabled = result.results.length === 0;
      setAvailabilityMessage(result.results.length
        ? 'Prices shown are room subtotal only; final fees are calculated when the reservation is saved.'
        : 'No available rooms with configured rates match these dates and guest counts.', result.results.length === 0);
    } catch (error) {
      if (requestId !== availabilityRequest) return;
      accommodationSelect.replaceChildren(new Option('Availability could not be loaded', ''));
      setAvailabilityMessage(error.message, true);
      console.error('[Admin Reservation Availability]', error);
    }
  }

  function scheduleAvailabilityLoad() {
    window.clearTimeout(availabilityTimer);
    availabilityTimer = window.setTimeout(loadAvailableRooms, 250);
  }

  function openBookingDialog() {
    bookingForm.reset();
    checkInInput.min = manilaDateValue();
    checkInInput.value = manilaDateValue(1);
    checkOutInput.min = checkInInput.value;
    checkOutInput.value = manilaDateValue(2);
    adultsInput.value = '1';
    childrenInput.value = '0';
    paymentReferenceWrap.hidden = true;
    setAvailabilityMessage('Checking room availability…');
    bookingDialog.showModal();
    loadAvailableRooms();
    document.getElementById('fd-first-name').focus();
  }

  document.getElementById('new-front-desk-booking')?.addEventListener('click', openBookingDialog);
  document.getElementById('front-desk-dialog-close')?.addEventListener('click', () => bookingDialog.close());
  document.getElementById('front-desk-dialog-cancel')?.addEventListener('click', () => bookingDialog.close());
  [checkInInput, checkOutInput, adultsInput, childrenInput].forEach((input) => {
    input.addEventListener('change', () => {
      if (input === checkInInput) checkOutInput.min = checkInInput.value;
      scheduleAvailabilityLoad();
    });
  });
  paymentCollected.addEventListener('change', () => {
    paymentReferenceWrap.hidden = !paymentCollected.checked;
    if (!paymentCollected.checked) {
      document.getElementById('fd-payment-reference').value = '';
    }
  });

  bookingForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!bookingForm.reportValidity()) return;
    const csrfToken = sessionStorage.getItem('tp_csrf_token');
    if (!csrfToken) {
      setAvailabilityMessage('Your admin session is still loading. Please wait a moment and try again.', true);
      return;
    }

    bookingSubmit.disabled = true;
    setAvailabilityMessage('Rechecking inventory and saving the confirmed reservation…');
    const payload = {
      accommodation_type_id: Number(accommodationSelect.value),
      adults: Number(adultsInput.value),
      children: Number(childrenInput.value),
      check_in: checkInInput.value,
      check_out: checkOutInput.value,
      check_in_time: document.getElementById('fd-check-in-time').value,
      check_out_time: document.getElementById('fd-check-out-time').value,
      guest_first_name: document.getElementById('fd-first-name').value.trim(),
      guest_last_name: document.getElementById('fd-last-name').value.trim(),
      guest_email: document.getElementById('fd-email').value.trim(),
      guest_phone: document.getElementById('fd-phone').value.trim(),
      guest_country: document.getElementById('fd-country').value.trim(),
      airport_transfer: document.getElementById('fd-airport-transfer').checked,
      special_requests: document.getElementById('fd-special-requests').value.trim(),
      terms_accepted: document.getElementById('fd-terms-accepted').checked,
      payment_collected: paymentCollected.checked,
      payment_reference: document.getElementById('fd-payment-reference').value.trim(),
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not create the reservation.');
      const reservation = result.reservation;
      bookingDialog.close();
      bookingForm.reset();
      window.TrogonsToast.show({
        type: 'success',
        title: 'Front-desk reservation confirmed',
        message: `${reservation.reference} · ${reservation.unit_code} · ${money.format(reservation.total_pesos)} · ${reservation.payment_status === 'verified' ? 'Paid in full' : 'Payment due'}`,
        action: {
          label: 'View reservation',
          href: `detail.html?reference=${encodeURIComponent(reservation.reference)}`,
        },
      });
      page = 1;
      await load();
    } catch (error) {
      setAvailabilityMessage(error.message, true);
      console.error('[Admin Reservation Create]', error);
    } finally {
      bookingSubmit.disabled = false;
    }
  });

  load();
})();
