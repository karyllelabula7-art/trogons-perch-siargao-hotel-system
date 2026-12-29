document.addEventListener('DOMContentLoaded', () => {
  const apiBase = '../../../backend/api/';
  const reference = new URLSearchParams(window.location.search).get('reference');
  const title = document.getElementById('food-order-title');
  const message = document.getElementById('food-order-message');
  const status = document.getElementById('food-order-status');
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  let attempts = 0;
  let localVerificationAttempts = 0;
  let csrfToken = '';
  let orderToastId = null;

  function showOrderToast(type, titleText, messageText, action = null) {
    const options = { type, title: titleText, message: messageText, action };
    if (orderToastId && window.TrogonsToast.update(orderToastId, options)) {
      if (type !== 'progress') orderToastId = null;
      return;
    }
    orderToastId = window.TrogonsToast.show(options);
    if (type !== 'progress') orderToastId = null;
  }

  function foodOrderPresentation(order) {
    const readyFor = order.fulfillment_type === 'delivery' ? 'delivery' : 'collection';
    const paymentProvider = order.payment_provider === 'xendit' ? 'Xendit' : 'PayMongo';
    const details = {
      pending_payment: ['Payment processing', `We are waiting for ${paymentProvider} to verify your payment.`, 'Awaiting online payment'],
      pending_confirmation: ['Food order received', 'Your order is waiting for staff confirmation.', 'Awaiting staff confirmation'],
      paid: ['Payment verified', `${paymentProvider} verified your payment. Your order is waiting for staff confirmation.`, 'Awaiting staff confirmation'],
      confirmed: ['Food order confirmed', 'Staff confirmed your order. Preparation will begin next.', 'Confirmed'],
      preparing: ['Order being prepared', 'The restaurant is preparing your order.', 'Preparing'],
      ready: ['Order ready', `Your order is ready for ${readyFor}.`, `Ready for ${readyFor}`],
      completed: ['Order completed', 'Your food order has been completed.', 'Completed'],
      cancelled: ['Food order cancelled', 'This order was cancelled. Contact the resort if you already paid.', 'Cancelled'],
    };
    const [titleText, messageText, statusText] =
      details[order.status] || ['Food order received', 'Your order status is being updated by the resort.', 'Order received'];
    return { titleText, messageText, statusText };
  }

  function clearSubmittedOrderCart() {
    localStorage.removeItem('trogons-perch-order-cart');
    sessionStorage.removeItem('trogons-perch-order-cart-submitted');
    window.dispatchEvent(new Event('trogons-order-cart-updated'));
  }

  if (!reference) {
    title.textContent = 'Food order not found';
    message.textContent = 'No order reference was provided. Please return to the menu and try again.';
    status.textContent = 'No order reference';
    showOrderToast('error', 'Food order not found', 'No order reference was provided.');
    return;
  }

  document.getElementById('food-order-reference').textContent = reference;
  document.getElementById('food-order-message-link').href =
    `../../customer/messages/messages.html?reference=${encodeURIComponent(reference)}`;

  async function refresh() {
    try {
      let response = await fetch(
        `${apiBase}customer/orders.php?reference=${encodeURIComponent(reference)}`,
        { credentials: 'same-origin', cache: 'no-store' }
      );
      let result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'The food order could not be loaded.');
      }

      let order = result.order;
      if (order.test_payment_verification_available &&
          order.payment_method !== 'cash_on_delivery' &&
          order.status === 'pending_payment' &&
          order.payment_status !== 'verified' &&
          localVerificationAttempts < 6) {
        localVerificationAttempts += 1;
        try {
          if (!csrfToken) {
            const sessionResponse = await fetch(`${apiBase}auth/session.php`, {
              credentials: 'same-origin',
              cache: 'no-store',
            });
            const session = await sessionResponse.json();
            if (!sessionResponse.ok || !session.success || !session.csrf_token) {
              throw new Error(session.message || 'Your sign-in session could not be verified.');
            }
            csrfToken = session.csrf_token;
          }
          const verificationResponse = await fetch(`${apiBase}customer/verify-checkout-payment.php`, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': csrfToken,
            },
            body: JSON.stringify({ reference }),
          });
          const verification = await verificationResponse.json();
          if (!verificationResponse.ok || !verification.success) {
            throw new Error(verification.message || 'The payment provider could not verify this checkout yet.');
          }
          if (verification.paid) {
            response = await fetch(
              `${apiBase}customer/orders.php?reference=${encodeURIComponent(reference)}`,
              { credentials: 'same-origin', cache: 'no-store' }
            );
            result = await response.json();
            if (!response.ok || !result.success) {
              throw new Error(result.message || 'The food order could not be refreshed.');
            }
            order = result.order;
          }
        } catch (verificationError) {
          console.warn('[Food order payment verification]', verificationError);
        }
      }
      const itemList = document.getElementById('food-order-items');
      itemList.replaceChildren(...order.items.map((item) => {
        const row = document.createElement('li');
        row.textContent = `${item.quantity} × ${item.name}${item.option ? ` (${item.option})` : ''} — ${item.display_price} each`;
        return row;
      }));
      document.getElementById('food-order-subtotal').textContent = money.format(order.subtotal_pesos);
      document.getElementById('food-order-vat').textContent = money.format(order.vat_pesos);
      document.getElementById('food-order-service').textContent = money.format(order.service_charge_pesos);
      document.getElementById('food-order-delivery-fee').textContent = money.format(order.delivery_fee_pesos || 0);
      document.getElementById('food-order-payment-method').textContent =
        String(order.payment_method || '').replaceAll('_', ' ');
      if (order.fulfillment_type === 'delivery') {
        document.getElementById('food-order-delivery-address').textContent = order.delivery_address || '';
        document.getElementById('food-order-delivery-address-row').hidden = false;
      }
      if (order.reservation_reference) {
        const reservationLink = document.createElement('a');
        reservationLink.href = `../../customer/reservations/reservations.html?reference=${encodeURIComponent(order.reservation_reference)}`;
        reservationLink.textContent = `${order.reservation_room_name || 'Room'}${order.reservation_unit_code ? ` · ${order.reservation_unit_code}` : ''} · ${order.reservation_reference}`;
        document.getElementById('food-order-reservation').replaceChildren(reservationLink);
        document.getElementById('food-order-reservation-row').hidden = false;
      }
      document.getElementById('food-order-total').textContent = money.format(order.total_pesos);

      const presentation = foodOrderPresentation(order);
      if (order.payment_method === 'cash_on_delivery') {
        title.textContent = presentation.titleText;
        message.textContent = order.payment_status === 'verified'
          ? presentation.messageText
          : order.status === 'cancelled'
            ? presentation.messageText
            : `${presentation.messageText} Cash is due on delivery; the delivery fee is an estimate and may be confirmed by staff.`;
        status.textContent = order.payment_status === 'verified'
          ? `Cash collection recorded · ${presentation.statusText}`
          : presentation.statusText;
        showOrderToast(
          order.status === 'cancelled' ? 'warning' : 'success',
          presentation.titleText,
          presentation.messageText,
          { label: 'Message the resort', href: document.getElementById('food-order-message-link').href }
        );
        clearSubmittedOrderCart();
        return;
      }

      if (order.payment_status === 'verified') {
        title.textContent = presentation.titleText;
        message.textContent = presentation.messageText;
        status.textContent = `${presentation.statusText} · Payment verified`;
        showOrderToast(
          order.status === 'cancelled' ? 'warning' : 'success',
          presentation.titleText,
          `${presentation.messageText} Payment was verified.`,
          { label: 'Message the resort', href: document.getElementById('food-order-message-link').href }
        );
        clearSubmittedOrderCart();
        return;
      }
      if (order.payment_status === 'failed') {
        title.textContent = 'Payment needs assistance';
        message.textContent = 'We could not automatically verify this payment. Please contact the resort and share your order reference.';
        status.textContent = order.payment_note || 'Payment requires manual review.';
        showOrderToast(
          'error',
          'Payment could not be completed',
          order.payment_note || 'Please contact the resort and share your food order reference.',
          { label: 'Message the resort', href: document.getElementById('food-order-message-link').href }
        );
        return;
      }

      title.textContent = 'Payment processing';
      const paymentProvider = order.payment_provider === 'xendit' ? 'Xendit' : 'PayMongo';
      message.textContent = `We are waiting for ${paymentProvider} to verify your payment. Do not pay again while this status is pending.`;
      status.textContent = `Pending ${paymentProvider} verification`;
      showOrderToast(
        'progress',
        'Payment is being verified…',
        `We are waiting for ${paymentProvider} to confirm your payment.`
      );
      attempts += 1;
      if (attempts < 18) window.setTimeout(refresh, 5000);
    } catch (error) {
      title.textContent = 'Unable to load food order';
      message.textContent = error.message;
      status.textContent = 'Could not verify order status';
      showOrderToast('error', 'Could not verify your food order', error.message);
    }
  }

  refresh();
});
