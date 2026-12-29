(() => {
  const apiBase = '../../../backend/api/customer/';
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  const date = new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  });

  function showMessage(target, message, isError = false) {
    if (!target) return;
    target.textContent = message;
    target.classList.toggle('is-error', isError);
  }

  async function getJson(url) {
    const response = await fetch(url, { credentials: 'same-origin' });
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Could not load booking data.');
    }
    return data;
  }

  function renderRecentReservations(reservations, emptyMessage = 'No reservations in your account yet.') {
    const tbody = document.getElementById('reservations-tbody');
    if (!tbody) return;
    tbody.replaceChildren();

    if (!reservations.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 6;
      cell.className = 'data-empty';
      cell.textContent = emptyMessage;
      row.append(cell);
      tbody.append(row);
      return;
    }

    reservations.forEach((reservation) => {
      const row = document.createElement('tr');
      const guests = reservation.adult_count + reservation.child_count;
      row.innerHTML = `
        <td>${escapeHtml(reservation.room_name_snapshot)}</td>
        <td>${date.format(new Date(`${reservation.check_in}T12:00:00+08:00`))}</td>
        <td>${date.format(new Date(`${reservation.check_out}T12:00:00+08:00`))}</td>
        <td>${guests}</td>
        <td>${money.format(reservation.total_pesos)}</td>
        <td><span class="status status-${escapeHtml(reservation.status)}">${escapeHtml(formatStatus(reservation.status))}</span></td>
      `;
      tbody.append(row);
    });
  }

  function renderRecentFoodOrders(orders) {
    const tbody = document.getElementById('food-orders-tbody');
    if (!tbody) return;
    tbody.replaceChildren();

    if (!orders.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 4;
      cell.className = 'data-empty';
      cell.textContent = 'No food orders in your account yet.';
      row.append(cell);
      tbody.append(row);
      return;
    }

    orders.slice(0, 5).forEach((order) => {
      const row = document.createElement('tr');
      const itemSummary = order.items
        .map((item) => `${item.quantity} × ${item.name}`)
        .join(', ');
      row.innerHTML = `
        <td>${escapeHtml(order.order_reference)}<small>${date.format(new Date(`${order.created_at.replace(' ', 'T')}Z`))}</small></td>
        <td>${escapeHtml(itemSummary)}</td>
        <td>${money.format(order.total_pesos)}</td>
        <td><span class="status status-${escapeHtml(order.status)}">${escapeHtml(formatStatus(order.status))}</span></td>
      `;
      tbody.append(row);
    });
  }

  function renderNextStay(stay, emptyMessage = 'No upcoming reservations are linked to your account.') {
    const container = document.getElementById('next-stay-content');
    if (!container) return;
    container.replaceChildren();

    if (!stay) {
      const empty = document.createElement('p');
      empty.className = 'data-empty';
      empty.textContent = emptyMessage;
      container.append(empty);
      return;
    }

    const panel = document.createElement('div');
    panel.className = 'next-stay-summary';
    panel.innerHTML = `
      <h3>${escapeHtml(stay.room_name_snapshot)}</h3>
      <p>${date.format(new Date(`${stay.check_in}T12:00:00+08:00`))} – ${date.format(new Date(`${stay.check_out}T12:00:00+08:00`))}</p>
      <p>Booking reference: ${escapeHtml(stay.booking_reference)}</p>
      <p>${stay.adult_count + stay.child_count} guest(s) · ${money.format(stay.total_pesos)} · <span class="status status-${escapeHtml(stay.status)}">${escapeHtml(formatStatus(stay.status))}</span></p>
    `;
    container.append(panel);
  }

  function formatStatus(status) {
    return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    })[character]);
  }

  async function loadDashboard() {
    const state = document.getElementById('customer-data-state');
    try {
      const [dashboard, reservations, foodOrders] = await Promise.all([
        getJson(`${apiBase}dashboard.php`),
        getJson(`${apiBase}reservations.php?page=1&page_size=5`),
        getJson(`${apiBase}orders.php`),
      ]);

      document.getElementById('stat-upcoming').textContent = dashboard.upcoming_stays;
      document.getElementById('stat-completed').textContent = dashboard.completed_stays;
      const hint = document.getElementById('stat-upcoming-hint');
      if (hint) {
        hint.textContent = dashboard.upcoming_stays === 1
          ? '1 upcoming reservation'
          : `${dashboard.upcoming_stays} upcoming reservations`;
      }

      const memberSince = document.getElementById('stat-member-since');
      if (memberSince) {
        memberSince.textContent = dashboard.member_since
          ? date.format(new Date(`${dashboard.member_since}T12:00:00+08:00`))
          : '—';
      }

      renderNextStay(dashboard.next_stay);
      renderRecentReservations(reservations.reservations);
      renderRecentFoodOrders(foodOrders.orders);
      showMessage(state, '');
    } catch (error) {
      showMessage(state, error.message, true);
      renderNextStay(null, 'Upcoming stay data could not be loaded.');
      renderRecentReservations([], 'Reservation data could not be loaded.');
      renderRecentFoodOrders([]);
      console.error('[Customer Dashboard]', error);
    }
  }

  loadDashboard();
})();
