(() => {
  const endpoint = '../../../backend/api/admin/reports.php';
  const state = document.getElementById('report-state');
  const number = new Intl.NumberFormat('en-PH');
  const peso = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  const dateFormatter = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeZone: 'Asia/Manila',
  });
  const dateTimeFormatter = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  });
  const printRowLimit = 12;
  let reportData;

  function showState(message, isError = false) {
    state.textContent = message;
    state.classList.toggle('is-error', isError);
  }

  function displayName(value) {
    return String(value ?? '')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function formatDate(value) {
    if (!value) return '—';
    const parsed = new Date(`${value}T12:00:00+08:00`);
    return Number.isNaN(parsed.getTime()) ? value : dateFormatter.format(parsed);
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const parsed = new Date(`${String(value).replace(' ', 'T')}+08:00`);
    return Number.isNaN(parsed.getTime()) ? value : dateTimeFormatter.format(parsed);
  }

  function formatPeriod(period) {
    if (period.scope === 'all_time') return 'All time';
    const from = new Date(`${period.from}T12:00:00+08:00`);
    const to = new Date(`${period.to_exclusive}T12:00:00+08:00`);
    to.setUTCDate(to.getUTCDate() - 1);
    return `${dateFormatter.format(from)} – ${dateFormatter.format(to)}`;
  }

  function appendEmpty(container, message) {
    const empty = document.createElement('p');
    empty.className = 'report-empty';
    empty.textContent = message;
    container.append(empty);
  }

  function renderSummary(summary) {
    const fields = {
      'room-reservation-count': summary.room_reservations,
      'room-revenue': summary.room_revenue_pesos,
      'food-order-count': summary.food_orders,
      'food-revenue': summary.food_revenue_pesos,
      'overall-revenue': summary.overall_revenue_pesos,
    };
    Object.entries(fields).forEach(([id, value]) => {
      document.getElementById(id).textContent = id.includes('revenue')
        ? peso.format(value)
        : number.format(value);
    });
  }

  function renderMonthlyChart(containerId, months, printMode = false) {
    const chart = document.getElementById(containerId);
    chart.replaceChildren();
    const highest = Math.max(
      0,
      ...months.flatMap((month) => [
        Number(month.room_reservations),
        Number(month.food_orders),
      ])
    );
    if (highest === 0) {
      appendEmpty(chart, 'No room reservations or food orders were recorded in this period.');
      return;
    }

    months.forEach((month) => {
      const item = document.createElement('div');
      item.className = printMode
        ? 'print-chart__month'
        : 'report-chart__month';

      if (!printMode) {
        const values = document.createElement('span');
        values.className = 'report-chart__value';
        values.textContent = `${number.format(month.room_reservations)} / ${number.format(month.food_orders)}`;
        item.append(values);
      }

      const track = document.createElement('div');
      track.className = printMode
        ? 'print-chart__bars'
        : 'report-chart__track';

      [
        { value: month.room_reservations, className: '' },
        { value: month.food_orders, className: 'is-food' },
      ].forEach((series) => {
        const bar = document.createElement('span');
        bar.className = printMode
          ? `print-chart__bar ${series.className}`.trim()
          : `report-chart__bar ${series.className}`.trim();
        const height = highest ? (Number(series.value) / highest) * 100 : 0;
        bar.style.setProperty(
          printMode ? '--print-bar-height' : '--report-bar-height',
          `${height}%`
        );
        bar.title = `${month.label}: ${number.format(series.value)}`;
        bar.setAttribute('aria-hidden', 'true');
        track.append(bar);
      });

      const label = document.createElement('span');
      label.textContent = month.label;
      item.append(track, label);
      chart.append(item);
    });
  }

  function statusRows(statuses) {
    const map = new Map(statuses.map((row) => [row.status, row.count]));
    return [
      ['Active', Array.from(map.entries())
        .filter(([status]) => [
          'pending_payment',
          'paid',
          'pending_confirmation',
          'confirmed',
          'preparing',
          'ready',
          'checked_in',
        ].includes(status))
        .reduce((sum, [, count]) => sum + Number(count), 0)],
      ['Completed', map.get('completed') || 0],
      ['Cancelled', map.get('cancelled') || 0],
      ['Expired', map.get('expired') || 0],
    ];
  }

  function renderStatusSummary(roomStatuses, foodStatuses) {
    const container = document.getElementById('report-status-summary');
    container.replaceChildren();
    [
      ['Room reservations', roomStatuses],
      ['Food orders', foodStatuses],
    ].forEach(([title, statuses]) => {
      const group = document.createElement('section');
      group.className = 'report-status__group';
      const heading = document.createElement('h3');
      heading.textContent = title;
      group.append(heading);
      statusRows(statuses).forEach(([label, count]) => {
        const row = document.createElement('div');
        row.className = 'report-status__row';
        const name = document.createElement('span');
        name.textContent = label;
        const value = document.createElement('strong');
        value.textContent = number.format(count);
        row.append(name, value);
        group.append(row);
      });
      container.append(group);
    });
  }

  function renderRanking(containerId, rows, valueKey, emptyMessage) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    if (!rows.length) {
      appendEmpty(container, emptyMessage);
      return;
    }
    const highest = Math.max(...rows.map((row) => Number(row[valueKey]) || 0));
    rows.slice(0, 5).forEach((row) => {
      const item = document.createElement('div');
      item.className = 'report-ranking__row';
      const label = document.createElement('div');
      label.className = 'report-ranking__label';
      const name = document.createElement('span');
      name.textContent = row.name;
      const value = document.createElement('strong');
      value.textContent = number.format(row[valueKey]);
      label.append(name, value);
      const track = document.createElement('div');
      track.className = 'report-ranking__track';
      const fill = document.createElement('span');
      fill.className = 'report-ranking__fill';
      fill.style.width = `${highest ? (Number(row[valueKey]) / highest) * 100 : 0}%`;
      track.append(fill);
      item.append(label, track);
      container.append(item);
    });
  }

  function transactionTimestamp(value) {
    const raw = String(value ?? '');
    const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
    const hasTimeZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized);
    const parsed = new Date(hasTimeZone ? normalized : `${normalized}+08:00`);
    return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
  }

  function combinedTransactions(reservations, orders) {
    const reservationsByReference = new Map(
      reservations.map((reservation) => [reservation.booking_reference, reservation])
    );
    const linkedOrders = new Map();
    orders.forEach((order) => {
      if (!order.reservation_reference || !reservationsByReference.has(order.reservation_reference)) return;
      const reservationOrders = linkedOrders.get(order.reservation_reference) || [];
      reservationOrders.push(order);
      linkedOrders.set(order.reservation_reference, reservationOrders);
    });
    const roomTransactions = reservations.map((reservation) => {
      const reservationOrders = linkedOrders.get(reservation.booking_reference) || [];
      const latestOrderAt = reservationOrders.reduce((latest, order) =>
        transactionTimestamp(order.created_at) > transactionTimestamp(latest)
          ? order.created_at
          : latest, reservation.created_at);
      return {
        type: 'Room',
        reference: reservation.booking_reference,
        customer: `${reservation.guest_first_name} ${reservation.guest_last_name}`,
        room: `${reservation.room_name_snapshot} · ${reservation.unit_code_snapshot}`,
        foodItems: reservationOrders.map((order) =>
          `${order.items || 'No item details'} · ${order.order_reference} (${displayName(order.status)})`
        ).join('\n'),
        date: `${formatDate(reservation.check_in)} – ${formatDate(reservation.check_out)}`,
        status: displayName(reservation.status),
        total: peso.format(reservation.total_pesos),
        paid: peso.format(reservation.net_paid_pesos),
        createdAt: latestOrderAt,
      };
    });
    const foodTransactions = orders
      .filter((order) => !order.reservation_reference || !reservationsByReference.has(order.reservation_reference))
      .map((order) => ({
      type: 'Food',
      reference: order.order_reference,
      customer: order.customer_name || 'Guest',
      room: order.reservation_reference
        ? `${order.reservation_room_name || 'Room'}${order.reservation_unit_code ? ` · ${order.reservation_unit_code}` : ''} · ${order.reservation_reference}`
        : '',
      foodItems: order.items || 'No item details',
      date: formatDateTime(order.created_at),
      status: displayName(order.status),
      total: peso.format(order.total_pesos),
      paid: displayName(order.payment_status),
      createdAt: order.created_at,
      }));

    return [...roomTransactions, ...foodTransactions].sort(
      (left, right) => transactionTimestamp(right.createdAt) - transactionTimestamp(left.createdAt)
    );
  }

  function renderTransactionRows(containerId, rows, emptyMessage, rowLimit = Infinity) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    if (!rows.length) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 9;
      cell.className = containerId === 'print-transaction-rows'
        ? 'print-empty-cell'
        : 'report-transaction-empty';
      cell.textContent = emptyMessage;
      row.append(cell);
      container.append(row);
      return;
    }

    rows.slice(0, rowLimit).forEach((transaction) => {
      const row = document.createElement('tr');
      [
        transaction.type,
        transaction.reference,
        transaction.customer,
        transaction.room,
        transaction.foodItems,
        transaction.date,
        transaction.status,
        transaction.total,
        transaction.paid,
      ].forEach((value, index) => {
        const cell = document.createElement('td');
        cell.textContent = value || '—';
        if (index === 0) cell.className = 'report-transaction-type';
        row.append(cell);
      });
      container.append(row);
    });
  }

  function renderTransactions(rows) {
    renderTransactionRows(
      'report-transaction-rows',
      rows,
      'No room reservations or food orders were recorded in this period.'
    );
    renderTransactionRows(
      'print-transaction-rows',
      rows,
      'No room reservations or food orders were recorded in this period.',
      printRowLimit
    );
  }

  function renderPrintStatus(summary) {
    const container = document.getElementById('print-status-grid');
    container.replaceChildren();
    [
      ['Room active', summary.room_active],
      ['Room completed', summary.room_completed],
      ['Room cancelled', summary.room_cancelled],
      ['Food active', summary.food_active],
      ['Food completed', summary.food_completed],
      ['Food cancelled', summary.food_cancelled],
    ].forEach(([label, count]) => {
      const item = document.createElement('article');
      const name = document.createElement('span');
      name.textContent = label;
      const value = document.createElement('strong');
      value.textContent = number.format(count);
      item.append(name, value);
      container.append(item);
    });
  }

  function renderPrintRanking(containerId, rows, valueKey, emptyMessage) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    if (!rows.length) {
      const item = document.createElement('li');
      item.textContent = emptyMessage;
      container.append(item);
      return;
    }
    rows.slice(0, 5).forEach((row) => {
      const item = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = row.name;
      const value = document.createElement('span');
      value.textContent = number.format(row[valueKey]);
      item.append(name, value);
      container.append(item);
    });
  }

  function renderPrintReport(result) {
    const summary = result.summary;
    document.getElementById('print-room-count').textContent = number.format(summary.room_reservations);
    document.getElementById('print-room-revenue').textContent = peso.format(summary.room_revenue_pesos);
    document.getElementById('print-food-count').textContent = number.format(summary.food_orders);
    document.getElementById('print-food-revenue').textContent = peso.format(summary.food_revenue_pesos);
    document.getElementById('print-overall-revenue').textContent = peso.format(summary.overall_revenue_pesos);
    document.getElementById('print-overall-revenue-footer').textContent = peso.format(summary.overall_revenue_pesos);
    renderMonthlyChart('print-monthly-chart', result.monthly, true);
    renderPrintStatus(summary);
    renderPrintRanking('print-popular-rooms', result.popular_rooms, 'booking_count', 'No room booking data.');
    renderPrintRanking('print-popular-foods', result.popular_foods, 'quantity', 'No food order data.');
    renderTransactions(combinedTransactions(result.reservations, result.food_orders));
  }

  async function load() {
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Could not load report data.');
      }
      reportData = result;
      const period = formatPeriod(result.period);
      document.getElementById('report-period-label').textContent = period;
      document.getElementById('print-report-period').textContent = period;
      renderSummary(result.summary);
      renderMonthlyChart('report-monthly-chart', result.monthly);
      renderStatusSummary(result.room_statuses, result.food_statuses);
      renderRanking('report-popular-rooms', result.popular_rooms, 'booking_count', 'No room booking data available.');
      renderRanking('report-popular-foods', result.popular_foods, 'quantity', 'No food order data available.');
      renderTransactions(combinedTransactions(result.reservations, result.food_orders));
      renderPrintReport(result);
      document.getElementById('print-report-btn').disabled = false;
      document.getElementById('export-report-btn').disabled = false;
      const generatedAt = new Date(result.generated_at_utc);
      document.getElementById('print-generated-at').textContent = dateTimeFormatter.format(generatedAt);
      showState(`Real transaction report · Asia/Manila · updated ${dateTimeFormatter.format(generatedAt)}`);
    } catch (error) {
      showState(error.message, true);
      [
        'report-monthly-chart',
        'report-status-summary',
        'report-popular-rooms',
        'report-popular-foods',
      ].forEach((id) => {
        const container = document.getElementById(id);
        container.replaceChildren();
        appendEmpty(container, 'Report data could not be loaded.');
      });
      renderTransactionRows('report-transaction-rows', [], 'Report data could not be loaded.');
      renderTransactionRows('print-transaction-rows', [], 'Report data could not be loaded.');
      console.error('[Admin Data Report]', error);
    }
  }

  function csvCell(value) {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  }

  document.getElementById('export-report-btn')?.addEventListener('click', () => {
    if (!reportData) return;
    const rows = [
      ['Reporting period', formatPeriod(reportData.period)],
      ['Source', 'Real room reservations and food orders'],
      [],
      ['Summary', 'Value'],
      ['Room reservations', reportData.summary.room_reservations],
      ['Room revenue (PHP)', reportData.summary.room_revenue_pesos],
      ['Food orders', reportData.summary.food_orders],
      ['Food revenue (PHP)', reportData.summary.food_revenue_pesos],
      ['Overall revenue (PHP)', reportData.summary.overall_revenue_pesos],
      [],
      ['Month', 'Room reservations', 'Room revenue', 'Food orders', 'Food revenue'],
      ...reportData.monthly.map((month) => [
        month.label,
        month.room_reservations,
        month.room_revenue_pesos,
        month.food_orders,
        month.food_revenue_pesos,
      ]),
      [],
      ['Popular room', 'Bookings', 'Booked value'],
      ...reportData.popular_rooms.map((room) => [
        room.name,
        room.booking_count,
        room.booked_value_pesos,
      ]),
      [],
      ['Popular food', 'Category', 'Orders', 'Quantity'],
      ...reportData.popular_foods.map((food) => [
        food.name,
        food.category,
        food.order_count,
        food.quantity,
      ]),
      [],
      ['Booking reference', 'Guest', 'Room', 'Check-in', 'Check-out', 'Guests', 'Status', 'Booking total', 'Net paid'],
      ...reportData.reservations.map((reservation) => [
        reservation.booking_reference,
        `${reservation.guest_first_name} ${reservation.guest_last_name}`,
        `${reservation.room_name_snapshot} · ${reservation.unit_code_snapshot}`,
        reservation.check_in,
        reservation.check_out,
        reservation.adult_count + reservation.child_count,
        displayName(reservation.status),
        reservation.total_pesos,
        reservation.net_paid_pesos,
      ]),
      [],
      ['Order reference', 'Customer', 'Items', 'Status', 'Payment', 'Total', 'Created'],
      ...reportData.food_orders.map((order) => [
        order.order_reference,
        order.customer_name,
        order.items,
        displayName(order.status),
        displayName(order.payment_status),
        order.total_pesos,
        order.created_at,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'trogons-perch-food-room-data-report.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  document.getElementById('print-report-btn')?.addEventListener('click', () => window.print());
  load();
})();
