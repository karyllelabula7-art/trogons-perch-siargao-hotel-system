(() => {
  const endpoint = '../../../backend/api/customer/reservations.php';
  const ordersEndpoint = '../../../backend/api/customer/orders.php';
  const pageSize = 10;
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
  let filter = 'upcoming';
  let page = 1;
  let loadId = 0;
  let foodOrders = [];
  let foodOrderFilter = 'all';
  let foodOrdersLoading = false;
  let foodOrdersRefreshPending = false;
  let trackedReservationUserId = null;
  let trackedReservationStatuses = new Map();
  let hasReservationStatusBaseline = false;
  let reservationStatusStorageAvailable = true;
  const reservationStatusLabels = {
    pending_payment: 'Awaiting payment',
    pending_confirmation: 'Awaiting admin approval',
    confirmed: 'Confirmed',
    checked_in: 'Checked in',
    completed: 'Completed',
    cancelled: 'Cancelled',
    expired: 'Expired',
  };

  async function load() {
    const currentLoad = ++loadId;
    const state = document.getElementById('customer-reservations-state');
    const list = document.getElementById('customer-reservations-list');
    const pagination = document.getElementById('customer-reservations-pagination');
    if (!list || !pagination) return;

    try {
      const params = new URLSearchParams({
        page,
        page_size: pageSize,
        filter,
        include_status_snapshot: '1',
      });
      const response = await fetch(`${endpoint}?${params}`, { credentials: 'same-origin' });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Could not load reservations.');
      if (currentLoad !== loadId) return;
      trackReservationStatusChanges(data.user_id, data.status_snapshot);

      document.getElementById('count-all').textContent = data.status_counts.all;
      document.getElementById('count-upcoming').textContent = data.status_counts.upcoming;
      document.getElementById('count-completed').textContent = data.status_counts.completed;
      document.getElementById('count-cancelled').textContent = data.status_counts.cancelled;
      renderReservations(data.reservations, list);
      renderPagination(data.pagination, pagination);
      if (state) {
        state.textContent = data.pagination.total
          ? ''
          : 'No reservations match this status for your account.';
        state.classList.remove('is-error');
      }
    } catch (error) {
      if (currentLoad !== loadId) return;
      list.replaceChildren();
      pagination.replaceChildren();
      if (state) {
        state.textContent = error.message;
        state.classList.add('is-error');
      }
      console.error('[Customer Reservations]', error);
    }
  }

  async function loadFoodOrders() {
    const state = document.getElementById('customer-food-orders-state');
    const list = document.getElementById('customer-food-orders-list');
    if (!state || !list) return;
    if (foodOrdersLoading) {
      foodOrdersRefreshPending = true;
      return;
    }
    foodOrdersLoading = true;

    try {
      const response = await fetch(ordersEndpoint, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Could not load food orders.');
      if (!Array.isArray(data.orders)) throw new Error('Food order data is incomplete.');
      foodOrders = data.orders;
      renderFoodOrders();
    } catch (error) {
      foodOrders = [];
      list.replaceChildren();
      updateFoodOrderCounts(foodOrders);
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Customer Food Orders]', error);
    } finally {
      foodOrdersLoading = false;
      if (foodOrdersRefreshPending) {
        foodOrdersRefreshPending = false;
        void loadFoodOrders();
      }
    }
  }

  function updateFoodOrderCounts(orders) {
    const inProgress = orders.filter((order) => !['completed', 'cancelled'].includes(order.status));
    document.getElementById('food-order-count-all').textContent = String(orders.length);
    document.getElementById('food-order-count-in-progress').textContent = String(inProgress.length);
    document.getElementById('food-order-count-completed').textContent =
      String(orders.filter((order) => order.status === 'completed').length);
    document.getElementById('food-order-count-cancelled').textContent =
      String(orders.filter((order) => order.status === 'cancelled').length);
  }

  function renderFoodOrders() {
    const state = document.getElementById('customer-food-orders-state');
    const list = document.getElementById('customer-food-orders-list');
    if (!state || !list) return;
    updateFoodOrderCounts(foodOrders);
    list.replaceChildren();

    const visibleOrders = foodOrderFilter === 'all'
      ? foodOrders
      : foodOrders.filter((order) => foodOrderFilter === 'in_progress'
        ? !['completed', 'cancelled'].includes(order.status)
        : order.status === foodOrderFilter);
    if (!foodOrders.length || !visibleOrders.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 5;
      cell.className = 'data-empty';
      cell.textContent = foodOrders.length
        ? 'No food orders match this status.'
        : 'No food orders are linked to this account. Sign in with the same account used at checkout.';
      row.append(cell);
      list.append(row);
      state.textContent = foodOrders.length ? 'No food orders match this status.' : '';
      state.classList.remove('is-error');
      return;
    }

    visibleOrders.forEach((order) => {
      const row = document.createElement('tr');
      const created = date.format(new Date(`${order.created_at.replace(' ', 'T')}Z`));
      const items = order.items.map((item) =>
        `${item.quantity} × ${item.name}${item.option ? ` (${item.option})` : ''}`
      ).join(', ');
      const fulfillment = order.fulfillment_type === 'delivery'
        ? `Delivery: ${order.delivery_address}`
        : 'At the resort';
      [
        ['Reference / Date', `${order.order_reference}\n${created}`],
        ['Items', `${items}\n${fulfillment}`],
        ['Amount', `${money.format(order.total_pesos)}${order.refunded_pesos ? ` · Refunded ${money.format(order.refunded_pesos)}` : ''}${order.pending_refund_pesos ? ` · Refund pending ${money.format(order.pending_refund_pesos)}` : ''}`],
      ].forEach(([label, value]) => {
        const cell = document.createElement('td');
        cell.dataset.label = label;
        cell.textContent = value;
        row.append(cell);
      });
      const statusCell = document.createElement('td');
      statusCell.dataset.label = 'Order progress';
      statusCell.append(renderFoodOrderProgress(order));
      row.append(statusCell);
      const actionCell = document.createElement('td');
      actionCell.dataset.label = 'Action';
      const messageLink = document.createElement('a');
      messageLink.className = 'customer-button';
      messageLink.href = `../messages/messages.html?reference=${encodeURIComponent(order.order_reference)}`;
      messageLink.textContent = 'Message resort';
      actionCell.append(messageLink);
      if (order.can_cancel) {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'customer-button';
        cancel.textContent = 'Cancel unpaid order';
        cancel.addEventListener('click', async () => {
          if (!window.confirm(`Cancel unpaid order ${order.order_reference}? Its history will remain saved.`)) return;
          cancel.disabled = true;
          try {
            const cancelResponse = await fetch(ordersEndpoint, {
              method: 'PATCH',
              credentials: 'same-origin',
              headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
              },
              body: JSON.stringify({ reference: order.order_reference, action: 'cancel' }),
            });
            const result = await cancelResponse.json();
            if (!cancelResponse.ok || !result.success) {
              throw new Error(result.message || 'Could not cancel this food order.');
            }
            state.textContent = result.message;
            await loadFoodOrders();
          } catch (error) {
            state.textContent = error.message;
            state.classList.add('is-error');
            cancel.disabled = false;
          }
        });
        actionCell.append(cancel);
      }
      row.append(actionCell);
      list.append(row);
    });
    state.textContent = `${visibleOrders.length} of ${foodOrders.length} food order(s) shown.`;
    state.classList.remove('is-error');
  }

  function renderFoodOrderProgress(order) {
    const progress = document.createElement('div');
    progress.className = 'food-order-progress';

    const statusLabels = {
      pending_payment: 'Awaiting payment',
      paid: 'Paid · awaiting staff confirmation',
      pending_confirmation: 'Awaiting staff confirmation',
      confirmed: 'Confirmed',
      preparing: 'Preparing',
      ready: order.fulfillment_type === 'delivery' ? 'Ready for delivery' : 'Ready for collection',
      completed: 'Completed',
      cancelled: 'Cancelled',
    };
    const paymentLabel = order.payment_method === 'cash_on_delivery'
      ? order.payment_status === 'verified'
        ? 'Cash collected'
        : order.status === 'completed'
          ? 'Cash collection not recorded'
          : 'Cash due on delivery'
      : order.payment_status === 'verified'
        ? `Payment verified · ${String(order.payment_method || '').replaceAll('_', ' ')}`
        : order.payment_status === 'failed'
          ? 'Payment needs attention'
          : 'Awaiting online payment';

    const heading = document.createElement('strong');
    heading.className = 'food-order-progress__status';
    heading.textContent = order.status === 'pending_payment' && order.payment_status === 'failed'
      ? 'Payment needs attention'
      : statusLabels[order.status] || formatStatus(String(order.status || 'pending'));
    const payment = document.createElement('span');
    payment.className = 'food-order-progress__payment';
    if (order.payment_status === 'failed') payment.classList.add('is-error');
    payment.textContent = paymentLabel;
    progress.append(heading, payment);

    if (order.status === 'cancelled') return progress;

    const stages = [
      ['received', 'Received'],
      ['confirmation', 'Staff confirms'],
      ['preparing', 'Preparing'],
      ['ready', 'Ready'],
      ['completed', 'Completed'],
    ];
    const stageByStatus = {
      pending_payment: 0,
      pending_confirmation: 1,
      paid: 1,
      confirmed: 2,
      preparing: 3,
      ready: 4,
      completed: stages.length,
    };
    const activeStage = stageByStatus[order.status] ?? 0;
    const timeline = document.createElement('ol');
    timeline.className = 'food-order-progress__steps';
    timeline.setAttribute('aria-label', 'Food order progress');
    stages.forEach(([stage, label], index) => {
      const step = document.createElement('li');
      step.className = 'food-order-progress__step';
      if (index < activeStage || order.status === 'completed') {
        step.classList.add('is-complete');
      } else if (index === activeStage) {
        step.classList.add('is-current');
        step.setAttribute('aria-current', 'step');
      }
      step.dataset.stage = stage;
      step.textContent = label;
      timeline.append(step);
    });
    progress.append(timeline);
    return progress;
  }

  function renderReservations(reservations, list) {
    list.replaceChildren();
    reservations.forEach((reservation) => {
      const card = document.createElement('article');
      card.className = 'reservation-card';
      const nights = Math.round(
        (new Date(`${reservation.check_out}T00:00:00Z`) - new Date(`${reservation.check_in}T00:00:00Z`)) / 86400000
      );
      const reservationStatus = reservation.status === 'pending_confirmation'
        ? 'Awaiting admin approval'
        : formatStatus(reservation.status);
      card.innerHTML = `
        <div class="reservation-summary">
          <h2>${escapeHtml(reservation.room_name_snapshot)}
            <span class="status status-${escapeHtml(reservation.status)}">${escapeHtml(reservationStatus)}</span>
          </h2>
          <div class="reservation-meta">
            <span>${date.format(new Date(`${reservation.check_in}T12:00:00+08:00`))} – ${date.format(new Date(`${reservation.check_out}T12:00:00+08:00`))} (${nights} night${nights === 1 ? '' : 's'})</span>
            <span>Ref: ${escapeHtml(reservation.booking_reference)}</span>
            <span>${reservation.adult_count + reservation.child_count} guest(s) · Unit ${escapeHtml(reservation.unit_code_snapshot)}</span>
          </div>
        </div>
        <div class="reservation-total">${money.format(reservation.total_pesos)}<small>Total Cost</small></div>
      `;
      card.querySelector('.reservation-summary').append(renderReservationProgress(reservation));
      const messageLink = document.createElement('a');
      messageLink.className = 'customer-button';
      messageLink.href = `../messages/messages.html?reference=${encodeURIComponent(reservation.booking_reference)}`;
      messageLink.textContent = 'Message resort';
      card.append(messageLink);
      list.append(card);
    });
  }

  function renderReservationProgress(reservation) {
    const progress = document.createElement('div');
    progress.className = 'food-order-progress reservation-progress';
    const heading = document.createElement('strong');
    heading.className = 'food-order-progress__status';
    heading.textContent = reservationStatusLabels[reservation.status] || formatStatus(reservation.status);
    progress.append(heading);
    if (['cancelled', 'expired'].includes(reservation.status)) return progress;

    const stages = ['Booking received', 'Confirmed', 'Checked in', 'Completed'];
    const stageByStatus = {
      pending_payment: 0,
      pending_confirmation: 1,
      confirmed: 2,
      checked_in: 3,
      completed: stages.length,
    };
    const activeStage = stageByStatus[reservation.status] ?? 0;
    const timeline = document.createElement('ol');
    timeline.className = 'food-order-progress__steps reservation-progress__steps';
    timeline.setAttribute('aria-label', 'Room reservation progress');
    stages.forEach((label, index) => {
      const step = document.createElement('li');
      step.className = 'food-order-progress__step';
      if (index < activeStage || reservation.status === 'completed') {
        step.classList.add('is-complete');
      } else if (index === activeStage) {
        step.classList.add('is-current');
        step.setAttribute('aria-current', 'step');
      }
      step.textContent = label;
      timeline.append(step);
    });
    progress.append(timeline);
    return progress;
  }

  function trackReservationStatusChanges(userId, snapshot) {
    if (!Number.isInteger(userId) || userId < 1 || !Array.isArray(snapshot)) {
      throw new Error('Reservation status updates could not be verified.');
    }

    if (trackedReservationUserId !== userId) {
      trackedReservationUserId = userId;
      trackedReservationStatuses = new Map();
      hasReservationStatusBaseline = false;
      if (reservationStatusStorageAvailable) {
        try {
          const saved = localStorage.getItem(`tp_reservation_statuses_v1_${userId}`);
          if (saved !== null) {
            const parsed = JSON.parse(saved);
            if (!parsed || !Array.isArray(parsed.statuses) ||
                parsed.statuses.some((entry) => !Array.isArray(entry) ||
                  entry.length !== 2 ||
                  typeof entry[0] !== 'string' ||
                  typeof entry[1] !== 'string')) {
              throw new Error('Saved reservation status data is invalid.');
            }
            trackedReservationStatuses = new Map(parsed.statuses);
            hasReservationStatusBaseline = true;
          }
        } catch (error) {
          reservationStatusStorageAvailable = false;
          console.error('[Customer Reservation Notifications] Saved status state could not be read.', error);
        }
      }
    }

    const currentStatuses = new Map();
    snapshot.forEach((reservation) => {
      if (!reservation || typeof reservation.booking_reference !== 'string' ||
          typeof reservation.status !== 'string') {
        throw new Error('Reservation status updates could not be verified.');
      }
      currentStatuses.set(reservation.booking_reference, reservation.status);
    });

    const changes = [];
    if (hasReservationStatusBaseline) {
      currentStatuses.forEach((status, reference) => {
        const previousStatus = trackedReservationStatuses.get(reference);
        if (previousStatus !== undefined && previousStatus !== status) {
          changes.push({ reference, status });
        }
      });
    }
    trackedReservationStatuses = currentStatuses;
    hasReservationStatusBaseline = true;

    if (reservationStatusStorageAvailable) {
      try {
        localStorage.setItem(
          `tp_reservation_statuses_v1_${userId}`,
          JSON.stringify({ statuses: [...currentStatuses] })
        );
      } catch (error) {
        reservationStatusStorageAvailable = false;
        console.error('[Customer Reservation Notifications] Status updates could not be saved.', error);
      }
    }

    changes.forEach(({ reference, status }) => {
      window.TrogonsToast?.show({
        type: ['cancelled', 'expired'].includes(status) ? 'warning' : 'info',
        title: 'Reservation status updated',
        message: `${reference} is now ${reservationStatusLabels[status] || formatStatus(status)}.`,
        action: { label: 'View reservations', href: '#room-reservations-heading' },
      });
    });
  }

  function renderPagination(pagination, container) {
    container.replaceChildren();
    if (pagination.pages <= 1) return;
    const summary = document.createElement('span');
    const first = (pagination.page - 1) * pagination.page_size + 1;
    const last = Math.min(pagination.page * pagination.page_size, pagination.total);
    summary.textContent = `Showing ${first}–${last} of ${pagination.total} reservations`;
    const controls = document.createElement('div');
    controls.className = 'reservation-page-controls';
    controls.append(
      pageButton('Previous', pagination.page > 1, () => { page -= 1; load(); }),
      pageButton(`${pagination.page} / ${pagination.pages}`, false),
      pageButton('Next', pagination.page < pagination.pages, () => { page += 1; load(); })
    );
    container.append(summary, controls);
  }

  function pageButton(label, enabled, onClick) {
    const button = document.createElement('button');
    button.className = 'customer-button';
    button.type = 'button';
    button.textContent = label;
    button.disabled = !enabled;
    if (enabled) button.addEventListener('click', onClick);
    return button;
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

  document.querySelectorAll('[data-reservation-filter]').forEach((tab) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      document.querySelectorAll('[data-reservation-filter]').forEach((item) => item.classList.remove('is-active'));
      tab.classList.add('is-active');
      document.querySelectorAll('[data-reservation-filter]').forEach((item) => {
        if (item === tab) item.setAttribute('aria-current', 'page');
        else item.removeAttribute('aria-current');
      });
      filter = tab.dataset.reservationFilter;
      page = 1;
      const state = document.getElementById('customer-reservations-state');
      if (state) state.textContent = 'Loading reservations…';
      load();
    });
  });

  document.querySelectorAll('[data-food-order-filter]').forEach((tab) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      document.querySelectorAll('[data-food-order-filter]').forEach((item) => {
        item.classList.remove('is-active');
        item.removeAttribute('aria-current');
      });
      tab.classList.add('is-active');
      tab.setAttribute('aria-current', 'page');
      foodOrderFilter = tab.dataset.foodOrderFilter;
      renderFoodOrders();
    });
  });

  load();
  loadFoodOrders();
  window.setInterval(() => {
    if (!document.hidden) void load();
  }, 15000);
  window.setInterval(() => {
    if (!document.hidden) void loadFoodOrders();
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void load();
    if (!document.hidden) void loadFoodOrders();
  });
})();
