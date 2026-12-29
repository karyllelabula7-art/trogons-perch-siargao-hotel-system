(() => {
  const button = document.getElementById('booking-print-receipt');
  if (!button) return;

  const referenceFromUrl = new URLSearchParams(window.location.search).get('reference');
  const reference = referenceFromUrl || sessionStorage.getItem('tp_booking_reference');
  const apiBase = '../../../backend/api/';
  const peso = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[character]);
  }

  function formatDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—';
    const [year, month, day] = value.split('-').map(Number);
    return new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'long',
      timeZone: 'Asia/Manila',
    }).format(new Date(`${value}T12:00:00+08:00`));
  }

  function formatTime(value) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(value || ''));
    if (!match) return '—';
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
  }

  function formatStatus(value) {
    return String(value || 'unknown')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function paymentDescription(reservation) {
    if (reservation.payment_status === 'verified') {
      return reservation.status === 'pending_confirmation'
        ? 'Payment verified; the booking is awaiting resort approval.'
        : 'Payment verified.';
    }
    if (reservation.payment_status === 'failed') return 'Payment was not completed.';
    if (reservation.payment_method === 'cash_on_arrival') {
      return reservation.status === 'pending_confirmation'
        ? 'No payment collected; payment is due at the property only if the booking is approved.'
        : 'Payment is due at the property.';
    }
    return 'Payment is pending.';
  }

  function receiptTitle(status) {
    if (status === 'pending_confirmation') return 'Booking Request Receipt';
    if (status === 'pending_payment') return 'Booking Payment Summary';
    if (status === 'cancelled' || status === 'expired') return 'Reservation Record';
    return 'Booking Receipt';
  }

  function row(label, value) {
    return `<div class="detail-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  }

  function createReceiptHtml(reservation) {
    const roomName = [
      reservation.room_name_snapshot,
      reservation.unit_code_snapshot,
    ].filter(Boolean).join(' · ');
    const checkIn = formatDate(reservation.check_in);
    const checkOut = formatDate(reservation.booked_check_out || reservation.check_out);
    const dateStart = new Date(`${reservation.check_in}T12:00:00`);
    const dateEnd = new Date(`${reservation.booked_check_out || reservation.check_out}T12:00:00`);
    const nights = Number.isNaN(dateStart.getTime()) || Number.isNaN(dateEnd.getTime())
      ? '—'
      : String(Math.max(0, Math.round((dateEnd - dateStart) / 86400000)));
    const status = String(reservation.status || 'unknown');
    const subtotal = Number(reservation.nightly_subtotal_pesos || 0);
    const transfer = Number(reservation.airport_transfer_pesos || 0);
    const ecoLevy = Number(reservation.eco_levy_pesos || 0);
    const total = Number(reservation.total_pesos || 0);
    const otherCharges = Math.max(
      0,
      Number(reservation.additional_charges_pesos || 0) - transfer - ecoLevy
    );
    const issued = new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: 'Asia/Manila',
    }).format(new Date());
    const logoPath = new URL('../../../assets/images/logo.png', window.location.href).href;
    const chargeRows = [
      row(`Room subtotal · ${nights} nights`, peso.format(subtotal)),
      ...(transfer > 0 ? [row('Airport transfer', peso.format(transfer))] : []),
      ...(ecoLevy > 0 ? [row('Eco levy', peso.format(ecoLevy))] : []),
      ...(otherCharges > 0 ? [row('Other additional charges', peso.format(otherCharges))] : []),
    ].join('');
    const specialRequests = reservation.special_requests
      ? `<section class="card"><h2>Special requests</h2><p>${escapeHtml(reservation.special_requests)}</p></section>`
      : '';

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(receiptTitle(status))} · ${escapeHtml(reservation.booking_reference)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #f3f0e8; color: #1a2a1e; font: 15px/1.55 Arial, sans-serif; }
    .receipt { max-width: 760px; margin: 32px auto; padding: 44px; background: #fff; border-radius: 18px; box-shadow: 0 16px 42px rgba(22,40,28,.12); }
    .actions { display: flex; justify-content: flex-end; gap: 10px; max-width: 760px; margin: 20px auto 0; }
    .actions button { padding: 11px 18px; border: 0; border-radius: 999px; background: #1f3d2e; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
    .actions .secondary { background: #e9eee9; color: #1f3d2e; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding-bottom: 24px; border-bottom: 2px solid #1f3d2e; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 52px; height: 52px; border-radius: 50%; object-fit: cover; }
    .brand-name { font: 600 22px Georgia, serif; color: #16281c; }
    .brand-sub { color: #68776d; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
    .doc { text-align: right; }
    .doc small { color: #b87a3a; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
    .doc h1 { margin: 3px 0; font: 600 22px Georgia, serif; }
    .reference { color: #1f3d2e; font-weight: 700; }
    .status { display: flex; justify-content: space-between; gap: 20px; margin: 24px 0; padding: 16px 20px; border-radius: 12px; background: #1f3d2e; color: #fff; }
    .status small { display: block; color: #d5dfd8; font-size: 11px; letter-spacing: .1em; text-transform: uppercase; }
    .status strong { display: block; margin-top: 3px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    .card { margin-bottom: 18px; padding: 20px; border-radius: 12px; background: #f7f5f0; }
    h2 { margin: 0 0 12px; color: #b87a3a; font-size: 12px; letter-spacing: .12em; text-transform: uppercase; }
    .room { margin: 0 0 4px; font: 600 21px Georgia, serif; }
    .muted { margin: 0; color: #68776d; }
    .detail-row { display: flex; justify-content: space-between; gap: 18px; padding: 8px 0; border-bottom: 1px solid rgba(22,40,28,.08); }
    .detail-row:last-child { border-bottom: 0; }
    .detail-row span { color: #68776d; }
    .detail-row strong { text-align: right; }
    .charges { margin-top: 18px; }
    .total { display: flex; justify-content: space-between; gap: 18px; margin-top: 16px; padding: 17px 20px; border-radius: 12px; background: #16281c; color: #fff; font-weight: 700; }
    .total strong { font: 700 25px Georgia, serif; }
    footer { display: flex; justify-content: space-between; gap: 20px; margin-top: 28px; padding-top: 18px; border-top: 1px solid #e4e8e4; color: #68776d; font-size: 12px; }
    @media (max-width: 620px) { .receipt { margin: 12px; padding: 24px; } header, .status, footer { align-items: flex-start; flex-direction: column; } .doc { text-align: left; } .grid { grid-template-columns: 1fr; gap: 0; } }
    @media print { body { background: #fff; } .receipt { max-width: none; margin: 0; padding: 0; border-radius: 0; box-shadow: none; } .actions { display: none; } @page { size: A4; margin: 14mm; } }
  </style>
</head>
<body>
  <nav class="actions" aria-label="Receipt actions">
    <button class="secondary" type="button" onclick="window.close()">Close</button>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </nav>
  <main class="receipt">
    <header>
      <div class="brand">
        <img src="${escapeHtml(logoPath)}" alt="">
        <div><div class="brand-name">Trogon's Perch</div><div class="brand-sub">Siargao Island, Philippines</div></div>
      </div>
      <div class="doc">
        <small>Reservation document</small>
        <h1>${escapeHtml(receiptTitle(status))}</h1>
        <div class="reference">${escapeHtml(reservation.booking_reference)}</div>
      </div>
    </header>
    <section class="status" aria-label="Booking and payment status">
      <div><small>Reservation status</small><strong>${escapeHtml(formatStatus(status))}</strong></div>
      <div><small>Payment status</small><strong>${escapeHtml(paymentDescription(reservation))}</strong></div>
      <div><small>Issued</small><strong>${escapeHtml(issued)}</strong></div>
    </section>
    <section class="card">
      <h2>Stay details</h2>
      <p class="room">${escapeHtml(roomName || 'Reserved accommodation')}</p>
      <p class="muted">Trogon's Perch · General Luna, Siargao, Philippines</p>
      <div class="grid charges">
        <div>
          ${row('Check-in', checkIn)}
          ${row('Arrival time', formatTime(reservation.check_in_time))}
          ${row('Number of nights', nights)}
        </div>
        <div>
          ${row('Check-out', checkOut)}
          ${row('Departure time', formatTime(reservation.check_out_time))}
          ${row('Guests', `${Number(reservation.adult_count || 0)} adults, ${Number(reservation.child_count || 0)} children`)}
        </div>
      </div>
    </section>
    <div class="grid">
      <section class="card">
        <h2>Primary guest</h2>
        ${row('Name', `${reservation.guest_first_name || ''} ${reservation.guest_last_name || ''}`.trim() || '—')}
        ${row('Email', reservation.guest_email || '—')}
        ${row('Phone', reservation.guest_phone || '—')}
      </section>
      <section class="card">
        <h2>Reservation charges</h2>
        ${chargeRows}
        <div class="total"><span>Reservation total</span><strong>${peso.format(total)}</strong></div>
      </section>
    </div>
    ${specialRequests}
    <footer>
      <span>Trogon's Perch Resort · General Luna, Siargao</span>
      <span>Keep this document and present the booking reference at reception.</span>
    </footer>
  </main>
  <script>window.addEventListener('load', () => { window.focus(); window.print(); });</script>
</body>
</html>`;
  }

  function notifyError(message) {
    if (window.TrogonsToast) {
      window.TrogonsToast.show({
        type: 'error',
        title: 'Receipt could not be opened',
        message,
      });
    } else {
      window.alert(message);
    }
  }

  button.addEventListener('click', async () => {
    if (!reference) {
      notifyError('No reservation reference was found. Open your booking confirmation again from My Reservations.');
      return;
    }
    const receiptWindow = window.open('', '_blank', 'width=900,height=1000,scrollbars=yes');
    if (!receiptWindow) {
      notifyError('Please allow pop-ups for this site to open and print your booking receipt.');
      return;
    }

    button.disabled = true;
    try {
      const response = await fetch(
        `${apiBase}customer/bookings.php?reference=${encodeURIComponent(reference)}`,
        { credentials: 'same-origin', cache: 'no-store' }
      );
      const result = await response.json();
      if (!response.ok || !result.success || !result.reservation) {
        throw new Error(result.message || 'The latest booking details could not be loaded.');
      }

      receiptWindow.document.open();
      receiptWindow.document.write(createReceiptHtml(result.reservation));
      receiptWindow.document.close();
    } catch (error) {
      receiptWindow.close();
      console.error('[Booking receipt]', error);
      notifyError(error.message || 'The booking receipt could not be prepared. Please try again.');
    } finally {
      button.disabled = false;
    }
  });
})();
