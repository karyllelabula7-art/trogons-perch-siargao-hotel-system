(() => {
  const tbody = document.getElementById('admin-room-inventory');
  const state = document.getElementById('admin-room-inventory-state');
  if (!tbody || !state) return;
  const dateFormat = new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  });

  function addCell(row, text) {
    const cell = document.createElement('td');
    cell.textContent = text;
    row.append(cell);
  }

  function addStatusCell(row, value) {
    const cell = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = `status ${['published', 'draft', 'archived'].includes(value) ? value : 'inactive'}`;
    badge.textContent = value ? value[0].toUpperCase() + value.slice(1) : 'Unknown';
    cell.append(badge);
    row.append(cell);
  }

  function formatDate(value) {
    const date = new Date(`${value}T12:00:00+08:00`);
    return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
  }

  function addNextReservationCell(row, reservation) {
    const cell = document.createElement('td');
    if (!reservation) {
      cell.textContent = 'No upcoming reservation';
      row.append(cell);
      return;
    }

    cell.textContent = `${formatDate(reservation.check_in)} – ${formatDate(reservation.check_out)}`;
    const details = document.createElement('small');
    details.className = 'dash-cell-detail';
    const status = reservation.status === 'pending_confirmation'
      ? 'awaiting admin approval'
      : reservation.status.replaceAll('_', ' ');
    details.textContent = [reservation.unit_code_snapshot, status].filter(Boolean).join(' · ');
    cell.append(details);
    row.append(cell);
  }

  async function getJson(path) {
    const response = await fetch(`../../../backend/api/admin/${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Room inventory could not be loaded.');
    }
    return result;
  }

  async function load() {
    try {
      const typesResult = await getJson('accommodations.php');
      const reservations = [];
      let page = 1;
      let pageCount = 1;
      while (page <= pageCount) {
        const result = await getJson(`reservations.php?page=${page}&page_size=100`);
        reservations.push(...result.reservations);
        pageCount = result.pagination.pages;
        page++;
      }
      const publishedTypes = typesResult.accommodations.filter((type) => type.status === 'published');
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
      const now = Date.now();
      const activeReservations = reservations
        .filter((reservation) => {
          if (reservation.check_out <= today) return false;
          if (reservation.status === 'pending_payment') {
            return reservation.hold_expires_at &&
              new Date(`${reservation.hold_expires_at.replace(' ', 'T')}Z`).getTime() > now;
          }
          return ['pending_confirmation', 'confirmed', 'checked_in'].includes(reservation.status);
        })
        .sort((left, right) => left.check_in.localeCompare(right.check_in));
      tbody.replaceChildren();

      if (!publishedTypes.length) {
        const row = document.createElement('tr');
        const empty = document.createElement('td');
        empty.colSpan = 5;
        empty.className = 'data-empty';
        empty.textContent = 'No published room types yet. Add and publish room types under Manage rooms, units & rates.';
        row.append(empty);
        tbody.append(row);
      } else {
        publishedTypes.forEach((type) => {
          const row = document.createElement('tr');
          addCell(row, type.name);
          addStatusCell(row, type.status);
          addCell(row, `${type.max_guests} guests`);
          addCell(row, String(type.active_units));
          const next = activeReservations.find((reservation) =>
            reservation.room_name_snapshot === type.name
          );
          addNextReservationCell(row, next);
          tbody.append(row);
        });
      }
      state.textContent = `${publishedTypes.length} published room type(s). Active-unit inventory and reservations are live database data.`;
      state.classList.remove('is-error');
    } catch (error) {
      tbody.replaceChildren();
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 5;
      cell.textContent = error.message;
      row.append(cell);
      tbody.append(row);
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin room inventory]', error);
    }
  }

  load();
  window.addEventListener('admin-dashboard-refresh', load);
})();
