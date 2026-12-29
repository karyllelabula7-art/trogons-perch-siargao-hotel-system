(() => {
  const reference = new URLSearchParams(window.location.search).get('reference') || '';
  const endpoint = '../../../backend/api/admin/reservations.php';
  const paymentsEndpoint = '../../../backend/api/admin/reservation-payments.php';
  const maintenanceEndpoint = '../../../backend/api/admin/reservation-maintenance.php';
  const unitsEndpoint = '../../../backend/api/admin/units.php?status=active';
  const state = document.getElementById('reservation-detail-state');
  const grid = document.getElementById('reservation-detail-grid');
  const actions = document.getElementById('reservation-actions');
  const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
  const date = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
  const transitions = {
    pending_payment: ['cancelled'],
    pending_confirmation: ['confirmed', 'cancelled'],
    confirmed: ['checked_in', 'cancelled'],
    checked_in: ['completed'],
    completed: [],
    cancelled: [],
    expired: [],
  };
  let reservation;

  function formatStatus(value) {
    return String(value || '—').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function manilaToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  function eligibleTransitions() {
    const allowed = transitions[reservation.status] || [];
    const today = manilaToday();
    return allowed.filter((status) => {
      if (status === 'checked_in' && reservation.check_in > today) return false;
      if (status === 'completed' && (reservation.actual_check_out || reservation.check_out) > today) return false;
      return true;
    });
  }

  function setMessage(id, message, isError = false) {
    const target = document.getElementById(id);
    target.textContent = message;
    target.classList.toggle('is-error', isError);
  }

  async function request(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (options.method && options.method !== 'GET') {
      headers['X-CSRF-Token'] = sessionStorage.getItem('tp_csrf_token') || '';
    }
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers,
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The reservation request could not be completed.');
    }
    return result;
  }

  function renderDetails(targetId, entries) {
    const list = document.getElementById(targetId);
    list.replaceChildren();
    entries.forEach(([label, value]) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'reservation-detail-field';
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = String(value ?? '—');
      wrapper.append(term, detail);
      list.append(wrapper);
    });
  }

  function renderPayments(payments) {
    const tbody = document.getElementById('reservation-payment-rows');
    tbody.replaceChildren();
    if (!payments.length) {
      const row = document.createElement('tr');
      const empty = document.createElement('td');
      empty.colSpan = 8;
      empty.className = 'data-empty';
      empty.textContent = 'No payment records are associated with this reservation.';
      row.append(empty);
      tbody.append(row);
      return;
    }
    payments.forEach((payment) => {
      const row = document.createElement('tr');
      [
        formatStatus(payment.entry_type),
        payment.method,
        formatStatus(payment.status),
        money.format(payment.amount_pesos),
        payment.external_reference || '—',
        payment.note || '—',
        date.format(new Date(payment.created_at)),
      ].forEach((value) => {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      });
      const actionCell = document.createElement('td');
      if (payment.entry_type === 'refund' && payment.status === 'pending') {
        const action = document.createElement('div');
        action.className = 'payment-action';
        [
          ['Mark sent', 'verified'],
          ['Mark failed', 'failed'],
        ].forEach(([label, status]) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'admin-button button-outline button-sm';
          button.textContent = label;
          button.addEventListener('click', () => updateRefund(payment, status));
          action.append(button);
        });
        actionCell.append(action);
      } else {
        actionCell.textContent = '—';
      }
      row.append(actionCell);
      tbody.append(row);
    });
  }

  async function updateRefund(payment, status) {
    if (status === 'verified' &&
        !window.confirm('Confirm that the refund funds have already been returned to the guest.')) return;
    const prompt = status === 'verified'
      ? 'Enter the refund completion note or transfer reference:'
      : 'Enter why this refund could not be completed:';
    const note = window.prompt(prompt, payment.external_reference || '');
    if (note === null || !note.trim()) return;
    try {
      await request(paymentsEndpoint, {
        method: 'PATCH',
        body: JSON.stringify({ id: payment.id, status, note: note.trim() }),
      });
      await load();
    } catch (error) {
      setMessage('reservation-detail-state', error.message, true);
    }
  }

  function renderActions(financials, payments) {
    const statusSelect = document.getElementById('reservation-next-status');
    const allAllowed = transitions[reservation.status] || [];
    const allowed = eligibleTransitions();
    const checkInUnavailable = allAllowed.includes('checked_in') && reservation.check_in > manilaToday();
    const completionDate = reservation.actual_check_out || reservation.check_out;
    const completionUnavailable = allAllowed.includes('completed') && completionDate > manilaToday();
    statusSelect.replaceChildren();
    statusSelect.disabled = allowed.length === 0;
    if (allowed.length === 0) {
      statusSelect.add(new Option(`${formatStatus(reservation.status)} (current status)`, ''));
    } else {
      allowed.forEach((status) => {
        const label = reservation.status === 'pending_confirmation' && status === 'confirmed'
          ? 'Approve booking'
          : formatStatus(status);
        statusSelect.add(new Option(label, status));
      });
    }
    document.getElementById('reservation-status-save').disabled = allowed.length === 0;
    document.getElementById('reservation-status-reason').disabled = allowed.length === 0;
    document.getElementById('reservation-status-reason').placeholder =
      reservation.status === 'pending_confirmation'
        ? 'Confirm room and payment method review before approval'
        : 'Enter a reason for this status change';
    if (checkInUnavailable) {
      setMessage('reservation-status-state', `Check-in can be recorded on or after ${date.format(new Date(`${reservation.check_in}T12:00:00+08:00`))}.`);
    } else if (completionUnavailable) {
      setMessage('reservation-status-state', `Completion can be recorded on or after ${date.format(new Date(`${completionDate}T12:00:00+08:00`))}. Use early checkout after the guest actually leaves.`);
    } else if (!allowed.length) {
      setMessage('reservation-status-state', `${formatStatus(reservation.status)} is the current final status. No further status changes are available.`);
    } else if (reservation.status === 'pending_confirmation') {
      const cashDueAtProperty = payments.some((payment) =>
        payment.entry_type === 'payment' &&
        payment.method === 'cash_on_arrival' &&
        payment.status === 'pending'
      );
      setMessage(
        'reservation-status-state',
        cashDueAtProperty
          ? 'The guest selected pay at the property; no payment has been collected. Approve only after checking the room and stay details.'
          : 'Online payment is verified. Approve only after checking the assigned room and stay details.'
      );
    } else {
      setMessage('reservation-status-state', '');
    }

    const cashPanel = document.getElementById('cash-collection-panel');
    const canCollect = financials.balance_pesos > 0 &&
      ['confirmed', 'checked_in', 'completed'].includes(reservation.status);
    cashPanel.hidden = !canCollect;
    document.getElementById('cash-collection-amount').max = String(financials.balance_pesos);
    document.getElementById('cash-collection-amount').value = canCollect
      ? String(financials.balance_pesos)
      : '';

    const refundPanel = document.getElementById('refund-panel');
    const canRefund = financials.refundable_pesos > 0;
    refundPanel.hidden = !canRefund;
    document.getElementById('refund-amount').max = String(financials.refundable_pesos);
    document.getElementById('refund-amount').value = canRefund
      ? String(financials.refundable_pesos)
      : '';
  }

  async function renderMaintenanceControls() {
    const editPanel = document.getElementById('reservation-edit-panel');
    const earlyCheckoutPanel = document.getElementById('early-checkout-panel');
    const canEdit = ['pending_payment', 'pending_confirmation', 'confirmed'].includes(reservation.status);
    editPanel.hidden = !canEdit;
    earlyCheckoutPanel.hidden = reservation.status !== 'checked_in' || Boolean(reservation.actual_check_out);

    if (canEdit) {
      document.getElementById('reservation-edit-policy').textContent =
        reservation.status === 'pending_confirmation'
          ? 'Guest details and same-room-type unit corrections are available. Approve or cancel this booking before changing dates or room type. Any price adjustment, collection, or refund is handled separately.'
          : 'Available before check-in. Date or room changes use current nightly rates; the paid amount is not automatically refunded or collected. Record any approved payment or refund separately.';
      const editValues = {
        'reservation-edit-check-in': reservation.check_in,
        'reservation-edit-check-out': reservation.check_out,
        'reservation-edit-adults': reservation.adult_count,
        'reservation-edit-children': reservation.child_count,
        'reservation-edit-first-name': reservation.guest_first_name,
        'reservation-edit-last-name': reservation.guest_last_name,
        'reservation-edit-email': reservation.guest_email,
        'reservation-edit-phone': reservation.guest_phone || '',
        'reservation-edit-country': reservation.guest_country,
        'reservation-edit-date-of-birth': reservation.guest_date_of_birth || '',
        'reservation-edit-requests': reservation.special_requests || '',
      };
      Object.entries(editValues).forEach(([id, value]) => {
        document.getElementById(id).value = String(value ?? '');
      });

      const saveButton = document.getElementById('reservation-edit-save');
      try {
        const result = await request(unitsEndpoint);
        const units = result.units || [];
        if (!units.some((unit) => Number(unit.id) === Number(reservation.unit_id))) {
          units.push({
            id: reservation.unit_id,
            accommodation_name: reservation.accommodation_name,
            unit_code: reservation.unit_code,
          });
        }
        const unitSelect = document.getElementById('reservation-edit-unit');
        unitSelect.replaceChildren();
        units.forEach((unit) => {
          unitSelect.add(new Option(`${unit.accommodation_name} · ${unit.unit_code}`, String(unit.id)));
        });
        unitSelect.value = String(reservation.unit_id);
        saveButton.disabled = false;
        setMessage('reservation-edit-state', '');
      } catch (error) {
        saveButton.disabled = true;
        setMessage('reservation-edit-state', error.message, true);
      }
    }

    if (!earlyCheckoutPanel.hidden) {
      const earliestDate = new Date(`${reservation.check_in}T00:00:00Z`);
      earliestDate.setUTCDate(earliestDate.getUTCDate() + 1);
      const latestDate = new Date(`${reservation.check_out}T00:00:00Z`);
      latestDate.setUTCDate(latestDate.getUTCDate() - 1);
      document.getElementById('early-checkout-date').min = earliestDate.toISOString().slice(0, 10);
      document.getElementById('early-checkout-date').max = [
        latestDate.toISOString().slice(0, 10),
        manilaToday(),
      ].sort()[0];
      document.getElementById('early-checkout-date').value = '';
      document.getElementById('early-checkout-time').value = '';
      document.getElementById('early-checkout-reason').value = '';
      setMessage('early-checkout-state', '');
    }
  }

  function renderHistory(items) {
    const list = document.getElementById('reservation-history');
    list.replaceChildren();
    if (!items.length) {
      const entry = document.createElement('li');
      entry.textContent = `Current status: ${formatStatus(reservation.status)} · ${date.format(new Date(reservation.created_at))}`;
      list.append(entry);
      return;
    }
    items.forEach((item) => {
      const entry = document.createElement('li');
      const transition = item.from_status
        ? `${formatStatus(item.from_status)} → ${formatStatus(item.to_status)}`
        : formatStatus(item.to_status);
      entry.textContent = `${transition} · ${date.format(new Date(item.created_at))}${item.reason ? ` · ${item.reason}` : ''}`;
      list.append(entry);
    });
  }

  async function load() {
    if (!reference) {
      state.textContent = 'Choose a reservation from the list to view its real details.';
      return;
    }
    try {
      const result = await request(`${endpoint}?reference=${encodeURIComponent(reference)}`);
      reservation = result.reservation;
      const financials = result.financials;
      document.getElementById('reservation-detail-title').textContent = `Reservation ${reservation.booking_reference}`;
      renderDetails('reservation-guest-details', [
        ['Name', `${reservation.guest_first_name} ${reservation.guest_last_name}`],
        ['Email', reservation.guest_email],
        ['Phone', reservation.guest_phone || '—'],
        ['Date of birth', reservation.guest_date_of_birth || '—'],
        ['Adults', reservation.adult_count],
        ['Children', reservation.child_count],
        ['Booking source', reservation.booking_channel === 'front_desk' ? 'Front desk (staff-entered)' : 'Online'],
        ['Status', formatStatus(reservation.status)],
      ]);
      renderDetails('reservation-stay-details', [
        ['Accommodation', reservation.accommodation_name],
        ['Unit', reservation.unit_code],
        ['Check-in', date.format(new Date(`${reservation.check_in}T12:00:00+08:00`))],
        ['Booked check-out', date.format(new Date(`${reservation.check_out}T12:00:00+08:00`))],
        ...(reservation.actual_check_out
          ? [['Actual check-out', `${date.format(new Date(`${reservation.actual_check_out}T12:00:00+08:00`))} · ${String(reservation.actual_check_out_time || '').slice(0, 5)}`]]
          : []),
        ['Special requests', reservation.special_requests || 'None recorded'],
      ]);
      renderDetails('reservation-charge-details', [
        ['Nightly subtotal', money.format(reservation.nightly_subtotal_pesos)],
        ['Additional charges', money.format(reservation.additional_charges_pesos)],
        ['Total', money.format(reservation.total_pesos)],
        ['Paid net of refunds', money.format(financials.net_paid_pesos)],
        ['Balance due', money.format(financials.balance_pesos)],
        ['Refundable / not already pending', money.format(financials.refundable_pesos)],
        ['Currency', reservation.currency],
      ]);
      renderPayments(result.payments);
      renderHistory(result.history);
      renderActions(financials, result.payments);
      await renderMaintenanceControls();
      grid.hidden = false;
      actions.hidden = false;
      state.textContent = 'Live reservation details from the database.';
      state.classList.remove('is-error');
    } catch (error) {
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin Reservation Detail]', error);
    }
  }

  document.getElementById('reservation-edit-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('reservation-edit-save');
    button.disabled = true;
    try {
      const result = await request(maintenanceEndpoint, {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'edit',
          reference,
          unit_id: Number(document.getElementById('reservation-edit-unit').value),
          check_in: document.getElementById('reservation-edit-check-in').value,
          check_out: document.getElementById('reservation-edit-check-out').value,
          adult_count: Number(document.getElementById('reservation-edit-adults').value),
          child_count: Number(document.getElementById('reservation-edit-children').value),
          guest_first_name: document.getElementById('reservation-edit-first-name').value.trim(),
          guest_last_name: document.getElementById('reservation-edit-last-name').value.trim(),
          guest_email: document.getElementById('reservation-edit-email').value.trim(),
          guest_phone: document.getElementById('reservation-edit-phone').value.trim(),
          guest_country: document.getElementById('reservation-edit-country').value.trim(),
          guest_date_of_birth: document.getElementById('reservation-edit-date-of-birth').value,
          special_requests: document.getElementById('reservation-edit-requests').value.trim(),
          reason: document.getElementById('reservation-edit-reason').value.trim(),
        }),
      });
      setMessage('reservation-edit-state', result.message);
      document.getElementById('reservation-edit-reason').value = '';
      await load();
    } catch (error) {
      setMessage('reservation-edit-state', error.message, true);
      button.disabled = false;
    }
  });

  document.getElementById('early-checkout-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('early-checkout-save');
    button.disabled = true;
    try {
      const result = await request(maintenanceEndpoint, {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'early_checkout',
          reference,
          actual_check_out: document.getElementById('early-checkout-date').value,
          actual_check_out_time: document.getElementById('early-checkout-time').value,
          reason: document.getElementById('early-checkout-reason').value.trim(),
        }),
      });
      setMessage('early-checkout-state', result.message);
      await load();
    } catch (error) {
      setMessage('early-checkout-state', error.message, true);
      button.disabled = false;
    }
  });

  document.getElementById('reservation-status-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('reservation-status-save');
    button.disabled = true;
    try {
      const result = await request(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({
          reference,
          status: document.getElementById('reservation-next-status').value,
          reason: document.getElementById('reservation-status-reason').value.trim(),
        }),
      });
      setMessage('reservation-status-state', result.message);
      document.getElementById('reservation-status-reason').value = '';
      await load();
    } catch (error) {
      setMessage('reservation-status-state', error.message, true);
    } finally {
      button.disabled = !reservation || !eligibleTransitions().length;
    }
  });

  document.getElementById('cash-collection-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('cash-collection-save');
    button.disabled = true;
    try {
      const result = await request(paymentsEndpoint, {
        method: 'POST',
        body: JSON.stringify({
          reference,
          entry_type: 'payment',
          method: 'cash_on_arrival',
          amount_pesos: Number(document.getElementById('cash-collection-amount').value),
          external_reference: document.getElementById('cash-collection-reference').value.trim(),
          note: document.getElementById('cash-collection-note').value.trim(),
        }),
      });
      setMessage('cash-collection-state', result.message);
      document.getElementById('cash-collection-form').reset();
      await load();
    } catch (error) {
      setMessage('cash-collection-state', error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('refund-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('refund-save');
    button.disabled = true;
    try {
      const result = await request(paymentsEndpoint, {
        method: 'POST',
        body: JSON.stringify({
          reference,
          entry_type: 'refund',
          method: document.getElementById('refund-method').value,
          amount_pesos: Number(document.getElementById('refund-amount').value),
          external_reference: document.getElementById('refund-reference').value.trim(),
          note: document.getElementById('refund-note').value.trim(),
        }),
      });
      setMessage('refund-state', result.message);
      document.getElementById('refund-form').reset();
      await load();
    } catch (error) {
      setMessage('refund-state', error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  load();
})();
