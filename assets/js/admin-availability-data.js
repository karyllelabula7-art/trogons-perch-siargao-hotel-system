(() => {
  const apiBase = '../../../backend/api/admin/';
  const tbody = document.getElementById('availability-events');
  const state = document.getElementById('availability-state');
  const form = document.getElementById('availability-block-form');
  const unitSelect = document.getElementById('availability-unit');
  const calendarHead = document.getElementById('availability-calendar-head');
  const calendarBody = document.getElementById('availability-calendar-body');
  const calendarTypeFilter = document.getElementById('availability-calendar-unit-filter');
  const date = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
  const monthDate = new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekdayDate = new Intl.DateTimeFormat('en-PH', { weekday: 'short', timeZone: 'UTC' });
  const dayDate = new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  let displayedMonth = new Date(`${currentManilaDate().slice(0, 7)}-01T00:00:00Z`);
  let followsCurrentMonth = true;
  let blocks = [];
  let reservations = [];
  let units = [];
  let loading = false;
  let refreshRequested = false;

  function setMessage(target, message, isError = false) {
    target.textContent = message;
    target.classList.toggle('is-error', isError);
  }

  function currentManilaDate() {
    return new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: 'Asia/Manila',
    }).format(new Date());
  }

  async function getCsrfToken() {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const token = sessionStorage.getItem('tp_csrf_token');
      if (token) return token;
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    throw new Error('The admin CSRF token is unavailable. Reload the page and try again.');
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (options.method && options.method !== 'GET') {
      headers['X-CSRF-Token'] = await getCsrfToken();
    }
    const response = await fetch(apiBase + path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers,
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The availability request failed.');
    }
    return result;
  }

  function addCell(row, value) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }

  function dateKey(value) {
    return value.toISOString().slice(0, 10);
  }

  function nextDate(value) {
    const next = new Date(`${value}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return dateKey(next);
  }

  function addToCalendarMap(map, unitId, day, event) {
    const key = `${unitId}|${day}`;
    const events = map.get(key) || [];
    events.push(event);
    map.set(key, events);
  }

  function reservationIsOccupying(reservation) {
    if (['pending_confirmation', 'confirmed', 'checked_in'].includes(reservation.status)) return true;
    return reservation.status === 'pending_payment' && Number(reservation.payment_hold_active) === 1;
  }

  function reservationDescription(reservation) {
    const guest = `${reservation.guest_first_name} ${reservation.guest_last_name}`.trim();
    const status = reservation.status.replaceAll('_', ' ');
    const holdExpiry = reservation.status === 'pending_payment' && reservation.hold_expires_at
      ? ` · hold expires ${reservation.hold_expires_at} UTC`
      : '';
    return `${reservation.booking_reference} · ${guest} · ${status} · ${reservation.check_in} to ${reservation.check_out}${holdExpiry}`;
  }

  function renderCalendar() {
    const today = currentManilaDate();
    if (followsCurrentMonth) displayedMonth = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    const year = displayedMonth.getUTCFullYear();
    const month = displayedMonth.getUTCMonth();
    const monthStart = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const nextMonthDate = new Date(Date.UTC(year, month + 1, 1));
    const nextMonth = dateKey(nextMonthDate);
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const selectedType = calendarTypeFilter.value;
    const visibleUnits = units.filter((unit) =>
      !selectedType || String(unit.accommodation_type_id) === selectedType
    );
    const reservationsByDay = new Map();
    const blocksByDay = new Map();
    const checkoutsByDay = new Map();

    reservations.filter(reservationIsOccupying).forEach((reservation) => {
      if (!reservation.unit_id || reservation.check_in >= nextMonth || reservation.check_out <= monthStart) return;
      const start = reservation.check_in < monthStart ? monthStart : reservation.check_in;
      const end = reservation.check_out > nextMonth ? nextMonth : reservation.check_out;
      for (let stayDate = start; stayDate < end; stayDate = nextDate(stayDate)) {
        addToCalendarMap(reservationsByDay, reservation.unit_id, stayDate, reservation);
      }
      if (reservation.check_out >= monthStart && reservation.check_out < nextMonth) {
        addToCalendarMap(checkoutsByDay, reservation.unit_id, reservation.check_out, reservation);
      }
    });

    blocks.filter((block) => block.is_active).forEach((block) => {
      if (block.starts_on >= nextMonth || block.ends_on <= monthStart) return;
      const start = block.starts_on < monthStart ? monthStart : block.starts_on;
      const end = block.ends_on > nextMonth ? nextMonth : block.ends_on;
      for (let blockedDate = start; blockedDate < end; blockedDate = nextDate(blockedDate)) {
        addToCalendarMap(blocksByDay, block.unit_id, blockedDate, block);
      }
    });

    document.getElementById('availability-calendar-month').textContent = monthDate.format(displayedMonth);
    calendarHead.replaceChildren();
    const headingRow = document.createElement('tr');
    const unitHeading = document.createElement('th');
    unitHeading.className = 'availability-calendar-unit';
    unitHeading.scope = 'col';
    unitHeading.textContent = 'Room unit';
    headingRow.append(unitHeading);
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dayValue = new Date(Date.UTC(year, month, day));
      const heading = document.createElement('th');
      heading.scope = 'col';
      heading.textContent = String(day);
      const weekday = document.createElement('small');
      weekday.textContent = weekdayDate.format(dayValue);
      heading.append(weekday);
      headingRow.append(heading);
    }
    calendarHead.append(headingRow);

    calendarBody.replaceChildren();
    if (!visibleUnits.length) {
      const emptyRow = document.createElement('tr');
      const emptyCell = document.createElement('td');
      emptyCell.className = 'data-empty';
      emptyCell.colSpan = daysInMonth + 1;
      emptyCell.textContent = 'No accommodation units match this room type.';
      emptyRow.append(emptyCell);
      calendarBody.append(emptyRow);
      return;
    }

    visibleUnits.forEach((unit) => {
      const row = document.createElement('tr');
      const unitCell = document.createElement('th');
      unitCell.className = 'availability-calendar-unit';
      unitCell.scope = 'row';
      const code = document.createElement('strong');
      code.textContent = unit.unit_code;
      const description = document.createElement('small');
      description.textContent = `${unit.accommodation_name} · ${unit.status}`;
      unitCell.append(code, description);
      row.append(unitCell);

      for (let day = 1; day <= daysInMonth; day += 1) {
        const dayValue = new Date(Date.UTC(year, month, day));
        const dayKey = dateKey(dayValue);
        const cell = document.createElement('td');
        const reservationEvents = reservationsByDay.get(`${unit.id}|${dayKey}`) || [];
        const blockEvents = blocksByDay.get(`${unit.id}|${dayKey}`) || [];
        const checkoutEvents = checkoutsByDay.get(`${unit.id}|${dayKey}`) || [];
        let label = 'Available';
        let marker = '';
        let stateClass = 'is-available';

        if (reservationEvents.length > 1 || (reservationEvents.length && blockEvents.length) || blockEvents.length > 1) {
          stateClass = 'is-conflict';
          marker = '!';
          label = `Conflict: ${[...reservationEvents.map(reservationDescription), ...blockEvents.map((block) =>
            `${block.block_type.replaceAll('_', ' ')} block · ${block.reason || 'No reason recorded'}`
          )].join(' · ')}`;
        } else if (reservationEvents.length) {
          const reservation = reservationEvents[0];
          const isHold = reservation.status === 'pending_payment';
          stateClass = isHold ? 'is-hold' : 'is-booked';
          marker = reservation.check_in === dayKey ? (isHold ? 'HOLD' : 'IN') : '•';
          label = `${isHold ? 'Active payment hold' : 'Reserved'}: ${reservationDescription(reservation)}`;
        } else if (blockEvents.length) {
          const block = blockEvents[0];
          stateClass = 'is-blocked';
          marker = block.block_type === 'maintenance' ? 'M' : 'B';
          label = `${block.block_type.replaceAll('_', ' ')} block${block.reason ? `: ${block.reason}` : ''} · ${block.starts_on} to ${block.ends_on}`;
        } else if (unit.status !== 'active') {
          stateClass = unit.status === 'maintenance' ? 'is-blocked' : 'is-offline';
          marker = unit.status === 'maintenance' ? 'M' : 'OFF';
          label = unit.status === 'maintenance' ? 'Unit is under maintenance' : 'Unit is inactive';
        } else if (dayKey < today) {
          stateClass = 'is-past';
          label = 'Past date';
        } else if (checkoutEvents.length) {
          stateClass = 'is-checkout';
          marker = 'OUT';
          label = `Checkout date; available for a new check-in · ${checkoutEvents.map((item) => item.booking_reference).join(', ')}`;
        }

        cell.className = `availability-calendar-day ${stateClass}`;
        cell.textContent = marker;
        cell.title = `${unit.unit_code} · ${dayDate.format(dayValue)} · ${label}`;
        cell.setAttribute('aria-label', `${unit.unit_code}, ${dayDate.format(dayValue)}: ${label}`);
        row.append(cell);
      }
      calendarBody.append(row);
    });
  }

  function fillUnits(units) {
    const availableUnits = units.filter((unit) => unit.status !== 'inactive');
    unitSelect.replaceChildren(new Option(
      availableUnits.length ? 'Select an accommodation unit' : 'No active units available',
      ''
    ));
    availableUnits.forEach((unit) => {
      unitSelect.add(new Option(`${unit.accommodation_name} · ${unit.unit_code} (${unit.status})`, String(unit.id)));
    });
    unitSelect.disabled = availableUnits.length === 0;
    document.getElementById('availability-block-save').disabled = availableUnits.length === 0;
  }

  function fillCalendarTypeFilter(availableUnits) {
    const selected = calendarTypeFilter.value;
    const accommodationTypes = new Map();
    availableUnits.forEach((unit) => {
      accommodationTypes.set(String(unit.accommodation_type_id), unit.accommodation_name);
    });
    calendarTypeFilter.replaceChildren(new Option('All room types', ''));
    [...accommodationTypes.entries()]
      .sort((left, right) => left[1].localeCompare(right[1]))
      .forEach(([id, name]) => calendarTypeFilter.add(new Option(name, id)));
    calendarTypeFilter.value = accommodationTypes.has(selected) ? selected : '';
    window.refreshAdminContainedSelect(calendarTypeFilter);
  }

  function render(events) {
    tbody.replaceChildren();
    if (!events.length) {
      const row = document.createElement('tr');
      const empty = document.createElement('td');
      empty.colSpan = 5;
      empty.className = 'data-empty';
      empty.textContent = 'No reservations or availability blocks are recorded yet.';
      row.append(empty);
      tbody.append(row);
      return;
    }

    events.forEach((event) => {
      const row = document.createElement('tr');
      addCell(row, event.type);
      addCell(row, event.unit);
      addCell(row, event.period.split(' to ').map((day) =>
        date.format(new Date(`${day}T12:00:00+08:00`))
      ).join(' – '));
      addCell(row, event.details);
      const action = document.createElement('td');
      if (event.kind === 'block') {
        const wrapper = document.createElement('div');
        wrapper.className = 'availability-row-actions';
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'admin-button button-outline button-sm';
        edit.textContent = 'Edit';
        edit.dataset.editBlock = String(event.id);
        const visibility = document.createElement('button');
        visibility.type = 'button';
        visibility.className = 'admin-button button-outline button-sm';
        visibility.textContent = event.is_active ? 'Archive' : 'Restore';
        visibility.dataset.toggleBlock = String(event.id);
        wrapper.append(edit, visibility);
        action.append(wrapper);
      } else if (event.kind === 'reservation') {
        const link = document.createElement('a');
        link.href = `../reservations/detail.html?reference=${encodeURIComponent(event.reference)}`;
        link.textContent = 'View booking';
        action.append(link);
      } else {
        action.textContent = 'Managed in reservations';
      }
      row.append(action);
      tbody.append(row);
    });
  }

  function resetForm() {
    form.reset();
    document.getElementById('availability-block-id').value = '';
    document.getElementById('availability-form-heading').textContent = 'Availability block';
    document.getElementById('availability-block-save').textContent = 'Create block';
    document.getElementById('availability-block-cancel').hidden = true;
  }

  function editBlock(id) {
    const block = blocks.find((item) => item.id === id);
    if (!block) return;
    document.getElementById('availability-block-id').value = String(block.id);
    unitSelect.value = String(block.unit_id);
    document.getElementById('availability-start').value = block.starts_on;
    document.getElementById('availability-end').value = block.ends_on;
    document.getElementById('availability-type').value = block.block_type;
    document.getElementById('availability-reason').value = block.reason || '';
    document.getElementById('availability-form-heading').textContent = `Edit block · ${block.unit_code}`;
    document.getElementById('availability-block-save').textContent = 'Save block';
    document.getElementById('availability-block-cancel').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function load(silent = false) {
    if (loading) {
      refreshRequested = true;
      return;
    }
    loading = true;
    try {
      if (!silent) setMessage(state, 'Loading saved availability records…');
      const loadedReservations = [];
      let page = 1;
      let pages = 1;
      do {
        const data = await request(`reservations.php?page=${page}&page_size=100`);
        loadedReservations.push(...data.reservations);
        pages = data.pagination.pages;
        page += 1;
      } while (page <= pages);

      const [blocksResult, unitsResult] = await Promise.all([
        request('blocks.php'),
        request('units.php'),
      ]);
      reservations = loadedReservations;
      blocks = blocksResult.blocks;
      units = unitsResult.units;
      fillUnits(units);
      fillCalendarTypeFilter(units);
      renderCalendar();
      const events = [
        ...reservations.map((item) => ({
          kind: 'reservation',
          reference: item.booking_reference,
          start: item.check_in,
          type: 'Reservation',
          unit: item.unit_code_snapshot,
          period: `${item.check_in} to ${item.check_out}`,
          details: `${item.booking_reference} · ${item.guest_first_name} ${item.guest_last_name} · ${item.status.replaceAll('_', ' ')}`,
        })),
        ...blocks.map((item) => ({
          kind: 'block',
          id: item.id,
          is_active: item.is_active,
          start: item.starts_on,
          type: `${item.is_active ? 'Blocked' : 'Archived block'} · ${item.block_type.replaceAll('_', ' ')}`,
          unit: item.unit_code,
          period: `${item.starts_on} to ${item.ends_on}`,
          details: item.reason || 'No reason recorded',
        })),
      ].sort((a, b) => a.start.localeCompare(b.start));

      render(events);
      const updatedAt = new Intl.DateTimeFormat('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
      }).format(new Date());
      setMessage(state, `${events.length} reservation or block record(s) · live database data · updated ${updatedAt}`);
    } catch (error) {
      tbody.replaceChildren();
      calendarBody.replaceChildren();
      const calendarErrorRow = document.createElement('tr');
      const calendarError = document.createElement('td');
      calendarError.className = 'data-empty';
      calendarError.colSpan = 32;
      calendarError.textContent = `Room availability could not be loaded: ${error.message}`;
      calendarErrorRow.append(calendarError);
      calendarBody.append(calendarErrorRow);
      setMessage(state, error.message, true);
      console.error('[Admin Availability]', error);
    } finally {
      loading = false;
      if (refreshRequested) {
        refreshRequested = false;
        void load(true);
      }
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('availability-block-id').value;
    const button = document.getElementById('availability-block-save');
    button.disabled = true;
    try {
      const result = await request(`blocks.php${id ? `?id=${encodeURIComponent(id)}` : ''}`, {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({
          unit_id: Number(unitSelect.value),
          starts_on: document.getElementById('availability-start').value,
          ends_on: document.getElementById('availability-end').value,
          block_type: document.getElementById('availability-type').value,
          reason: document.getElementById('availability-reason').value.trim(),
        }),
      });
      setMessage(document.getElementById('availability-form-state'), result.message);
      resetForm();
      await load();
    } catch (error) {
      setMessage(document.getElementById('availability-form-state'), error.message, true);
    } finally {
      button.disabled = unitSelect.disabled;
    }
  });

  tbody.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-edit-block]');
    if (edit) {
      editBlock(Number(edit.dataset.editBlock));
      return;
    }
    const visibility = event.target.closest('[data-toggle-block]');
    if (!visibility) return;
    const id = Number(visibility.dataset.toggleBlock);
    const block = blocks.find((item) => item.id === id);
    if (!block) return;
    const isActive = !block.is_active;
    const action = isActive ? 'restore' : 'archive';
    const effect = isActive
      ? 'Those dates will become unavailable to guests again.'
      : 'The record will be kept and the dates will be open unless another booking or block applies.';
    if (!window.confirm(`${action === 'archive' ? 'Archive' : 'Restore'} the block for ${block.unit_code} from ${block.starts_on} to ${block.ends_on}? ${effect}`)) return;
    visibility.disabled = true;
    try {
      const result = await request(`blocks.php?id=${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: isActive }),
      });
      setMessage(document.getElementById('availability-form-state'), result.message);
      await load();
    } catch (error) {
      setMessage(document.getElementById('availability-form-state'), error.message, true);
      visibility.disabled = false;
    }
  });

  document.getElementById('availability-block-cancel').addEventListener('click', resetForm);
  calendarTypeFilter.addEventListener('change', renderCalendar);
  document.getElementById('availability-previous-month').addEventListener('click', () => {
    followsCurrentMonth = false;
    displayedMonth = new Date(Date.UTC(displayedMonth.getUTCFullYear(), displayedMonth.getUTCMonth() - 1, 1));
    renderCalendar();
  });
  document.getElementById('availability-next-month').addEventListener('click', () => {
    followsCurrentMonth = false;
    displayedMonth = new Date(Date.UTC(displayedMonth.getUTCFullYear(), displayedMonth.getUTCMonth() + 1, 1));
    renderCalendar();
  });
  document.getElementById('availability-current-month').addEventListener('click', () => {
    followsCurrentMonth = true;
    renderCalendar();
  });
  window.setInterval(() => {
    if (!document.hidden) void load(true);
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void load(true);
  });
  load();
})();
