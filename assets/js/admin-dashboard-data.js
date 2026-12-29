(() => {
  const apiBase = '../../../backend/api/admin/';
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
  const dateTime = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  });
  const statusFilter = document.getElementById('dashboard-reservation-status');
  const recentState = document.getElementById('admin-recent-reservations-state');
  const ordersState = document.getElementById('admin-recent-orders-state');
  let recentRequestId = 0;
  let ordersRequestId = 0;

  function formatStatus(status) {
    return String(status ?? 'unknown').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  async function getJson(url) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || 'Could not load dashboard data.');
    return data;
  }

  function renderRecentReservations(reservations, emptyMessage = 'No reservations match this status filter.') {
    const tbody = document.getElementById('admin-recent-reservations');
    if (!tbody) return;
    tbody.replaceChildren();
    if (!reservations.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.className = 'data-empty';
      cell.colSpan = 7;
      cell.textContent = emptyMessage;
      row.append(cell);
      tbody.append(row);
      return;
    }

    reservations.forEach((reservation) => {
      const row = document.createElement('tr');
      const referenceCell = document.createElement('td');
      const referenceLink = document.createElement('a');
      referenceLink.href = `../reservations/detail.html?reference=${encodeURIComponent(reservation.booking_reference)}`;
      referenceLink.textContent = reservation.booking_reference;
      referenceLink.setAttribute('aria-label', `Open reservation ${reservation.booking_reference}`);
      referenceCell.append(referenceLink);

      const guestCell = document.createElement('td');
      guestCell.textContent = `${reservation.guest_first_name || ''} ${reservation.guest_last_name || ''}`.trim() || 'Guest';
      if (reservation.guest_email) {
        const email = document.createElement('small');
        email.className = 'dash-cell-detail';
        email.textContent = reservation.guest_email;
        guestCell.append(email);
      }

      const roomCell = document.createElement('td');
      roomCell.textContent = reservation.room_name_snapshot || 'Room details unavailable';
      if (reservation.unit_code_snapshot) {
        const unit = document.createElement('small');
        unit.className = 'dash-cell-detail';
        unit.textContent = reservation.unit_code_snapshot;
        roomCell.append(unit);
      }

      const statusCell = document.createElement('td');
      const status = document.createElement('span');
      status.className = `status ${reservation.status || 'inactive'}`;
      status.textContent = reservation.status === 'pending_confirmation'
        ? 'Awaiting admin approval'
        : formatStatus(reservation.status);
      statusCell.append(status);

      [
        referenceCell,
        guestCell,
        roomCell,
        dateCell(reservation.check_in),
        dateCell(reservation.check_out),
        statusCell,
        moneyCell(reservation.total_pesos),
      ].forEach((cell) => row.append(cell));
      tbody.append(row);
    });
  }

  function dateCell(value) {
    const cell = document.createElement('td');
    cell.textContent = date.format(new Date(`${value}T12:00:00+08:00`));
    return cell;
  }

  function moneyCell(value) {
    const cell = document.createElement('td');
    cell.textContent = value === null || value === undefined ? '—' : money.format(Number(value));
    return cell;
  }

  function renderRecentOrders(orders, emptyMessage = 'No food orders have been submitted yet.') {
    const tbody = document.getElementById('admin-recent-orders');
    if (!tbody) return;
    tbody.replaceChildren();
    if (!orders.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.className = 'data-empty';
      cell.colSpan = 6;
      cell.textContent = emptyMessage;
      row.append(cell);
      tbody.append(row);
      return;
    }

    orders.forEach((order) => {
      const row = document.createElement('tr');
      const referenceCell = document.createElement('td');
      const referenceLink = document.createElement('a');
      referenceLink.href = `../orders/orders.html?reference=${encodeURIComponent(order.order_reference)}`;
      referenceLink.textContent = order.order_reference;
      referenceLink.setAttribute('aria-label', `Open food order ${order.order_reference}`);
      referenceCell.append(referenceLink);
      const createdAt = document.createElement('small');
      createdAt.className = 'dash-cell-detail';
      const parsedDate = new Date(`${String(order.created_at || '').replace(' ', 'T')}Z`);
      createdAt.textContent = Number.isNaN(parsedDate.getTime()) ? 'Date unavailable' : dateTime.format(parsedDate);
      referenceCell.append(createdAt);

      const customerCell = document.createElement('td');
      customerCell.textContent = order.customer_name || 'Guest';
      if (order.customer_email) {
        const email = document.createElement('small');
        email.className = 'dash-cell-detail';
        email.textContent = order.customer_email;
        customerCell.append(email);
      }

      const itemsCell = document.createElement('td');
      itemsCell.className = 'dash-order-items';
      const items = Array.isArray(order.items) ? order.items : [];
      const itemSummary = items.slice(0, 2).map((item) =>
        `${Number(item.quantity) || 0} × ${item.name || 'Item'}`
      );
      if (items.length > 2) itemSummary.push(`+${items.length - 2} more`);
      itemsCell.textContent = itemSummary.join(', ') || 'No item details';

      const fulfillmentCell = document.createElement('td');
      fulfillmentCell.textContent = order.fulfillment_type === 'delivery' ? 'Delivery' : 'At the resort';
      if (order.fulfillment_type === 'delivery' && order.delivery_zone) {
        const zone = document.createElement('small');
        zone.className = 'dash-cell-detail';
        zone.textContent = order.delivery_zone;
        fulfillmentCell.append(zone);
      }

      const statusCell = document.createElement('td');
      const status = document.createElement('span');
      const knownStatuses = ['pending_payment', 'paid', 'pending_confirmation', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
      status.className = `status ${knownStatuses.includes(order.status) ? order.status : 'inactive'}`;
      status.textContent = formatStatus(order.status);
      statusCell.append(status);
      const payment = document.createElement('small');
      payment.className = 'dash-cell-detail';
      payment.textContent = `Payment: ${formatStatus(order.payment_status)}`;
      statusCell.append(payment);

      const totalCell = document.createElement('td');
      totalCell.className = 'dash-order-total';
      totalCell.textContent = order.total_pesos === null || order.total_pesos === undefined
        ? '—'
        : money.format(Number(order.total_pesos));
      row.append(referenceCell, customerCell, itemsCell, fulfillmentCell, statusCell, totalCell);
      tbody.append(row);
    });
  }

  async function loadDashboardMetrics() {
    const state = document.getElementById('admin-dashboard-state');
    try {
      const dashboard = await getJson(`${apiBase}dashboard.php`);
      const metrics = dashboard.metrics;
      document.getElementById('metric-all').textContent = metrics.all_reservations;
      document.getElementById('metric-active').textContent = metrics.active_reservations;
      document.getElementById('metric-upcoming').textContent = metrics.upcoming_reservations;
      document.getElementById('metric-pending').textContent = metrics.pending_payment_reservations;
      document.getElementById('metric-approval').textContent = metrics.pending_confirmation_reservations;
      document.getElementById('metric-checkins').textContent = metrics.today_check_ins;
      document.getElementById('metric-checkouts').textContent = metrics.today_check_outs;
      document.getElementById('metric-completed').textContent = metrics.completed_reservations;
      document.getElementById('metric-revenue').textContent = money.format(metrics.net_verified_revenue_pesos);
      if (state) {
        state.textContent = `Live data · ${dashboard.timezone} · updated ${new Date(dashboard.generated_at_utc).toLocaleString('en-PH', { timeZone: dashboard.timezone })}`;
        state.classList.remove('is-error');
      }
    } catch (error) {
      if (state) {
        state.textContent = error.message;
        state.classList.add('is-error');
      }
      console.error('[Admin Dashboard]', error);
    }
  }

  async function loadRecentReservations() {
    if (!recentState) return;
    const requestId = ++recentRequestId;
    recentState.textContent = 'Loading recent reservations…';
    recentState.classList.remove('is-error');
    const params = new URLSearchParams({ page: '1', page_size: '5' });
    if (statusFilter?.value) params.set('status', statusFilter.value);
    try {
      const result = await getJson(`${apiBase}reservations.php?${params}`);
      if (requestId !== recentRequestId) return;
      renderRecentReservations(result.reservations);
      recentState.textContent = result.pagination.total
        ? `Showing up to 5 of ${result.pagination.total} matching reservation(s).`
        : 'No reservations have been recorded for this filter.';
    } catch (error) {
      if (requestId !== recentRequestId) return;
      renderRecentReservations([], 'Reservation data could not be loaded.');
      recentState.textContent = error.message;
      recentState.classList.add('is-error');
      console.error('[Admin Dashboard Reservations]', error);
    }
  }

  async function loadRecentOrders() {
    if (!ordersState) return;
    const requestId = ++ordersRequestId;
    ordersState.textContent = 'Loading recent food orders…';
    ordersState.classList.remove('is-error');
    try {
      const result = await getJson(`${apiBase}orders.php?limit=5`);
      if (requestId !== ordersRequestId) return;
      renderRecentOrders(result.orders);
      ordersState.textContent = result.orders.length
        ? `Showing the ${result.orders.length} most recent food order(s).`
        : 'No food orders have been submitted yet.';
    } catch (error) {
      if (requestId !== ordersRequestId) return;
      renderRecentOrders([], 'Food order data could not be loaded.');
      ordersState.textContent = error.message;
      ordersState.classList.add('is-error');
      console.error('[Admin Dashboard Food Orders]', error);
    }
  }

  async function refreshDashboard() {
    const button = document.getElementById('dashboard-refresh');
    if (!button || button.disabled) return;
    const label = button.querySelector('span');
    button.disabled = true;
    if (label) label.textContent = 'Refreshing…';
    try {
      await Promise.all([loadDashboardMetrics(), loadRecentReservations(), loadRecentOrders()]);
      window.dispatchEvent(new Event('admin-dashboard-refresh'));
    } finally {
      button.disabled = false;
      if (label) label.textContent = 'Refresh';
    }
  }

  const today = document.getElementById('dashboard-today');
  if (today) {
    today.textContent = new Intl.DateTimeFormat('en-PH', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'Asia/Manila',
    }).format(new Date());
  }

  document.getElementById('dashboard-refresh')?.addEventListener('click', refreshDashboard);
  statusFilter?.addEventListener('change', loadRecentReservations);
  loadDashboardMetrics();
  loadRecentReservations();
  loadRecentOrders();
})();
