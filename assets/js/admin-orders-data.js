(() => {
  const apiBase = '../../../backend/api/admin/orders.php';
  const refundsApi = '../../../backend/api/admin/menu-order-refunds.php';
  const list = document.getElementById('menu-orders-list');
  const state = document.getElementById('menu-orders-state');
  const searchInput = document.getElementById('menu-orders-search');
  const statusFilter = document.getElementById('menu-orders-status');
  const filterCount = document.getElementById('menu-orders-filter-count');
  const refundDialog = document.getElementById('order-refund-dialog');
  const refundForm = document.getElementById('order-refund-form');
  const refundAmount = document.getElementById('order-refund-amount');
  let allOrders = [];
  let referenceFilter = '';
  let refundOrder = null;
  let refundSubmitting = false;
  const transitions = {
    pending_payment: ['cancelled'],
    paid: ['confirmed', 'cancelled'],
    pending_confirmation: ['confirmed', 'cancelled'],
    confirmed: ['preparing', 'cancelled'],
    preparing: ['ready', 'cancelled'],
    ready: ['completed', 'cancelled'],
    completed: [],
    cancelled: [],
  };
  const transitionLabels = {
    confirmed: 'Accept order',
    preparing: 'Start preparing',
    ready: 'Mark ready',
    completed: 'Mark completed',
    cancelled: 'Cancel order',
  };
  const statusFilterContainer = document.getElementById('menu-orders-status-filter');
  const statusFilterTrigger = document.getElementById('menu-orders-status-trigger');
  const statusFilterCurrent = document.getElementById('menu-orders-status-current');
  const statusFilterOptions = document.getElementById('menu-orders-status-options');

  function syncStatusFilterControl() {
    if (!statusFilter || !statusFilterCurrent || !statusFilterOptions) return;
    const selectedOption = statusFilter.selectedOptions[0];
    if (!selectedOption) return;
    statusFilterCurrent.textContent = selectedOption.textContent;
    statusFilterOptions.querySelectorAll('[role="option"]').forEach((option) => {
      option.setAttribute('aria-selected', String(option.dataset.value === statusFilter.value));
    });
  }

  function closeStatusFilter(restoreFocus = false) {
    if (!statusFilterOptions || !statusFilterTrigger) return;
    statusFilterOptions.hidden = true;
    statusFilterOptions.classList.remove('is-above');
    statusFilterOptions.style.maxHeight = '';
    statusFilterOptions.style.top = '';
    statusFilterOptions.style.left = '';
    statusFilterOptions.style.width = '';
    statusFilterTrigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) statusFilterTrigger.focus();
  }

  function openStatusFilter() {
    if (!statusFilterOptions || !statusFilterTrigger) return;
    statusFilterOptions.hidden = false;
    statusFilterTrigger.setAttribute('aria-expanded', 'true');
    const rect = statusFilterTrigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    const desiredHeight = Math.min(320, statusFilterOptions.scrollHeight);
    const openAbove = spaceBelow < desiredHeight + 12 && spaceAbove > spaceBelow;
    const availableSpace = (openAbove ? spaceAbove : spaceBelow) - 12;
    statusFilterOptions.classList.toggle('is-above', openAbove);
    statusFilterOptions.style.maxHeight = `${Math.max(80, Math.min(320, availableSpace))}px`;
    const width = Math.min(rect.width, viewportWidth - 16);
    statusFilterOptions.style.width = `${width}px`;
    statusFilterOptions.style.left = `${Math.max(8, Math.min(rect.left, viewportWidth - width - 8))}px`;
    const menuHeight = statusFilterOptions.getBoundingClientRect().height;
    const preferredTop = openAbove ? rect.top - menuHeight - 6 : rect.bottom + 6;
    statusFilterOptions.style.top =
      `${Math.max(6, Math.min(preferredTop, viewportHeight - menuHeight - 6))}px`;
    syncStatusFilterControl();
    const selectedOption = statusFilterOptions.querySelector('[aria-selected="true"]');
    (selectedOption || statusFilterOptions.querySelector('[role="option"]'))?.focus();
  }

  function selectStatusFilter(value) {
    if (!statusFilter) return;
    statusFilter.value = value;
    statusFilter.dispatchEvent(new Event('change', { bubbles: true }));
    closeStatusFilter(true);
  }

  if (statusFilter && statusFilterContainer && statusFilterTrigger && statusFilterOptions) {
    Array.from(statusFilter.options).forEach((option, index) => {
      const item = document.createElement('button');
      item.id = `menu-orders-status-option-${index}`;
      item.type = 'button';
      item.className = 'admin-order-status-filter__option';
      item.setAttribute('role', 'option');
      item.dataset.value = option.value;
      item.textContent = option.textContent;
      statusFilterOptions.append(item);
    });
    syncStatusFilterControl();

    statusFilterTrigger.addEventListener('click', () => {
      if (statusFilterOptions.hidden) openStatusFilter();
      else closeStatusFilter();
    });
    statusFilterTrigger.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      openStatusFilter();
    });
    statusFilterOptions.addEventListener('click', (event) => {
      const option = event.target.closest('[role="option"]');
      if (option && statusFilterOptions.contains(option)) selectStatusFilter(option.dataset.value);
    });
    statusFilterOptions.addEventListener('keydown', (event) => {
      const options = Array.from(statusFilterOptions.querySelectorAll('[role="option"]'));
      const currentIndex = options.indexOf(document.activeElement);
      let nextIndex = currentIndex;
      if (event.key === 'ArrowDown') nextIndex = Math.min(currentIndex + 1, options.length - 1);
      else if (event.key === 'ArrowUp') nextIndex = Math.max(currentIndex - 1, 0);
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = options.length - 1;
      else if (event.key === 'Escape') {
        event.preventDefault();
        closeStatusFilter(true);
        return;
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (currentIndex >= 0) selectStatusFilter(options[currentIndex].dataset.value);
        return;
      } else return;
      event.preventDefault();
      options[nextIndex]?.focus();
    });
    statusFilter.addEventListener('change', syncStatusFilterControl);
    statusFilterContainer.addEventListener('focusout', (event) => {
      if (!statusFilterContainer.contains(event.relatedTarget)) closeStatusFilter();
    });
    document.addEventListener('pointerdown', (event) => {
      if (!statusFilterContainer.contains(event.target)) closeStatusFilter();
    });
    window.addEventListener('resize', () => closeStatusFilter());
    window.addEventListener('scroll', () => closeStatusFilter());
  }

  function cell(text) {
    const node = document.createElement('td');
    node.textContent = text || '—';
    return node;
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The food order request failed.');
    }
    return result;
  }

  function renderOrder(order) {
    const row = document.createElement('tr');
    const date = new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Manila',
    }).format(new Date(`${order.created_at.replace(' ', 'T')}Z`));
    row.append(cell(`${order.order_reference}\n${date}`));
    row.append(cell(`${order.customer_name}\n${order.customer_email}`));
    row.append(cell(order.items.map((item) =>
      `${item.quantity} × ${item.name}${item.option ? ` (${item.option})` : ''} — ${item.display_price} each`
    ).join('\n')));
    const chargeSummary = order.total_pesos === null
      ? ''
      : `Subtotal ₱${Number(order.subtotal_pesos).toLocaleString('en-PH')}\nVAT ₱${Number(order.vat_pesos).toLocaleString('en-PH')} · Service ₱${Number(order.service_charge_pesos).toLocaleString('en-PH')}\nDelivery ₱${Number(order.delivery_fee_pesos || 0).toLocaleString('en-PH')}\nTotal ₱${Number(order.total_pesos).toLocaleString('en-PH')}`;
    const deliverySummary = order.reservation_reference
      ? `For room booking ${order.reservation_reference} · ${order.reservation_room_name || 'Room'}${order.reservation_unit_code ? ` · ${order.reservation_unit_code}` : ''}`
      : order.fulfillment_type === 'delivery'
      ? `Delivery to ${order.delivery_address} · ${order.delivery_zone}`
      : 'At the resort';
    const paymentMethod = `Payment method: ${order.payment_method.replaceAll('_', ' ')}${order.payment_provider ? ` (${order.payment_provider})` : ''}`;
    const refundHistory = order.refunds.map((refund) =>
      `${refund.status} refund ₱${Number(refund.amount_pesos).toLocaleString('en-PH')} via ${refund.method}${refund.external_reference ? ` · ${refund.external_reference}` : ''}${refund.note ? ` · ${refund.note}` : ''}`
    ).join('\n');
    row.append(cell([deliverySummary, paymentMethod, order.customer_note, chargeSummary, refundHistory].filter(Boolean).join('\n') || '—'));

    const refundDetails = order.refunds.length
      ? ` · Refunded ₱${Number(order.verified_refund_pesos).toLocaleString('en-PH')} · Refund pending ₱${Number(order.pending_refund_pesos).toLocaleString('en-PH')}`
      : '';
    const paymentStatus = order.payment_status
      ? ` · Payment ${order.payment_status}${refundDetails}`
      : '';
    const statusCell = cell(`${order.status.replaceAll('_', ' ')}${paymentStatus}`);
    row.append(statusCell);

    const actionCell = document.createElement('td');
    const actions = document.createElement('div');
    actions.className = 'order-actions';
    const choices = transitions[order.status] || [];
    if (choices.length) {
      const dropdown = document.createElement('div');
      dropdown.className = 'admin-contained-select order-status-dropdown';
      dropdown.dataset.adminContainedSelect = '';
      dropdown.dataset.label = `Update ${order.order_reference} status`;
      const select = document.createElement('select');
      select.setAttribute('aria-label', `Update ${order.order_reference} status`);
      const prompt = document.createElement('option');
      prompt.value = '';
      prompt.textContent = 'Select next step';
      prompt.disabled = true;
      prompt.selected = true;
      select.append(prompt);
      choices.forEach((value) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = transitionLabels[value] || value.replaceAll('_', ' ');
        select.append(option);
      });
      const update = document.createElement('button');
      update.type = 'button';
      update.className = 'btn btn-outline btn-sm';
      update.textContent = 'Save status';
      update.disabled = true;
      select.addEventListener('change', () => {
        update.disabled = select.value === '';
      });
      update.addEventListener('click', async () => {
        update.disabled = true;
        const nextStatus = select.value;
        const toastId = window.TrogonsToast.show({
          type: 'progress',
          title: 'Updating food order…',
          message: `Saving the status for ${order.order_reference}.`,
        });
        try {
          await request(apiBase, {
            method: 'PATCH',
            headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
            body: JSON.stringify({ id: order.id, status: nextStatus }),
          });
          window.TrogonsToast.update(toastId, {
            type: 'success',
            title: 'Food order updated',
            message: `${order.order_reference} is now ${transitionLabels[nextStatus] || nextStatus.replaceAll('_', ' ')}.`,
          });
          await load();
        } catch (error) {
          state.textContent = error.message;
          state.classList.add('is-error');
          window.TrogonsToast.update(toastId, {
            type: 'error',
            title: 'Food order could not be updated',
            message: error.message,
          });
          update.disabled = false;
        }
      });
      dropdown.append(select);
      window.initializeAdminContainedSelect(dropdown);
      actions.append(dropdown, update);
    }

    if (order.payment_method === 'cash_on_delivery' &&
        order.payment_status === 'pending' && order.status !== 'cancelled') {
      const collectCash = document.createElement('button');
      collectCash.type = 'button';
      collectCash.className = 'btn btn-outline btn-sm';
      collectCash.textContent = 'Mark COD collected';
      collectCash.addEventListener('click', async () => {
        const note = window.prompt('Confirm cash was received. Add a collection note or receipt reference:');
        if (note === null || !note.trim()) return;
        collectCash.disabled = true;
        const toastId = window.TrogonsToast.show({
          type: 'progress',
          title: 'Recording payment…',
          message: `Verifying cash collection for ${order.order_reference}.`,
        });
        try {
          await request(apiBase, {
            method: 'PATCH',
            headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
            body: JSON.stringify({
              id: order.id,
              payment_action: 'collect_cash',
              note: note.trim(),
            }),
          });
          window.TrogonsToast.update(toastId, {
            type: 'success',
            title: 'Payment recorded',
            message: `Cash collection for ${order.order_reference} has been saved.`,
          });
          await load();
        } catch (error) {
          state.textContent = error.message;
          state.classList.add('is-error');
          window.TrogonsToast.update(toastId, {
            type: 'error',
            title: 'Payment could not be recorded',
            message: error.message,
          });
          collectCash.disabled = false;
        }
      });
      actions.append(collectCash);
    }

    if (order.refundable_pesos > 0) {
      const recordRefund = document.createElement('button');
      recordRefund.type = 'button';
      recordRefund.className = 'btn btn-outline btn-sm';
      recordRefund.textContent = `Record refund · up to ₱${Number(order.refundable_pesos).toLocaleString('en-PH')}`;
      recordRefund.addEventListener('click', () => openRefundDialog(order));
      actions.append(recordRefund);
    }

    order.refunds.filter((refund) => refund.status === 'pending').forEach((refund) => {
      const refundAction = document.createElement('div');
      refundAction.className = 'order-refund-pending';
      const label = document.createElement('span');
      label.textContent = `Pending refund ₱${Number(refund.amount_pesos).toLocaleString('en-PH')}`;
      refundAction.append(label);
      [
        ['Mark sent', 'verified'],
        ['Mark failed', 'failed'],
      ].forEach(([labelText, status]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-outline btn-sm';
        button.textContent = labelText;
        button.addEventListener('click', async () => {
          if (status === 'verified' &&
              !window.confirm('Confirm that the refund funds have already been returned to the customer.')) return;
          const note = window.prompt(
            status === 'verified' ? 'Enter the refund completion note or transfer reference:' : 'Enter why the refund could not be completed:',
            refund.external_reference || ''
          );
          if (note === null || !note.trim()) return;
          button.disabled = true;
          const toastId = window.TrogonsToast.show({
            type: 'progress',
            title: status === 'verified' ? 'Confirming refund…' : 'Updating refund…',
            message: `Saving the refund status for ${order.order_reference}.`,
          });
          try {
            await request(refundsApi, {
              method: 'PATCH',
              headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
              body: JSON.stringify({ id: refund.id, status, note: note.trim() }),
            });
            window.TrogonsToast.update(toastId, {
              type: status === 'verified' ? 'success' : 'warning',
              title: status === 'verified' ? 'Refund marked as sent' : 'Refund marked as failed',
              message: `Refund status for ${order.order_reference} has been updated.`,
            });
            await load();
          } catch (error) {
            state.textContent = error.message;
            state.classList.add('is-error');
            window.TrogonsToast.update(toastId, {
              type: 'error',
              title: 'Refund status could not be updated',
              message: error.message,
            });
            button.disabled = false;
          }
        });
        refundAction.append(button);
      });
      actions.append(refundAction);
    });

    if (!actions.childElementCount) {
      actionCell.textContent = 'No further changes';
    } else {
      actionCell.append(actions);
    }
    row.append(actionCell);
    return row;
  }

  function renderFilteredOrders() {
    const searchTerm = searchInput?.value.trim().toLocaleLowerCase() || '';
    const status = statusFilter?.value || '';
    const filteredOrders = allOrders.filter((order) => {
      if (status && order.status !== status) return false;
      const itemDetails = order.items.flatMap((item) => [item.name, item.option, item.category]);
      const searchableText = [
        order.order_reference,
        order.customer_name,
        order.customer_email,
        ...itemDetails,
      ].join(' ').toLocaleLowerCase();
      return searchableText.includes(searchTerm);
    });

    list.replaceChildren();
    if (!filteredOrders.length) {
      const row = document.createElement('tr');
      const empty = cell(allOrders.length
        ? 'No saved orders match the selected search and status.'
        : referenceFilter
          ? `No food order was found for reference ${referenceFilter}.`
          : 'No food orders have been submitted yet.');
      empty.colSpan = 6;
      empty.className = 'data-empty';
      row.append(empty);
      list.append(row);
    } else {
      list.append(...filteredOrders.map(renderOrder));
    }

    const summary = `${filteredOrders.length} of ${allOrders.length} saved order(s) shown.`;
    filterCount.textContent = summary;
    state.textContent = `${summary} Cash-on-delivery orders may be prepared while payment is due; record collection only after receipt.`;
    state.classList.remove('is-error');
  }

  async function load() {
    state.textContent = 'Loading saved orders…';
    state.classList.remove('is-error');
    try {
      referenceFilter = new URLSearchParams(window.location.search).get('reference')?.trim() || '';
      const endpoint = referenceFilter
        ? `${apiBase}?reference=${encodeURIComponent(referenceFilter)}`
        : apiBase;
      const result = await request(endpoint);
      allOrders = result.orders;
      renderFilteredOrders();
    } catch (error) {
      allOrders = [];
      list.replaceChildren();
      filterCount.textContent = '';
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin food orders]', error);
    }
  }

  function openRefundDialog(order) {
    refundOrder = order;
    refundForm.reset();
    const refundMethod = refundForm.querySelector('select[name="method"]');
    const refundChannel = order.payment_method === 'card' ? 'card' : 'gcash';
    refundMethod.value = order.payment_provider
      ? `${refundChannel}_${order.payment_provider}`
      : 'cash';
    refundAmount.max = String(order.refundable_pesos);
    refundAmount.value = String(order.refundable_pesos);
    document.getElementById('order-refund-title').textContent = `Record refund · ${order.order_reference}`;
    document.getElementById('order-refund-intro').textContent =
      `Enter the refund details. Up to ₱${Number(order.refundable_pesos).toLocaleString('en-PH')} can be refunded for this order.`;
    refundDialog.showModal();
    refundAmount.focus();
  }

  refundForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!refundOrder || !refundForm.reportValidity()) return;
    const orderReference = refundOrder.order_reference;
    const submit = refundForm.querySelector('button[type="submit"]');
    const closeButton = document.getElementById('order-refund-dialog-close');
    const cancelButton = document.getElementById('order-refund-dialog-cancel');
    refundSubmitting = true;
    submit.disabled = true;
    closeButton.disabled = true;
    cancelButton.disabled = true;
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Saving refund details…',
      message: `Recording a pending refund for ${orderReference}.`,
    });
    try {
      const formData = new FormData(refundForm);
      await request(refundsApi, {
        method: 'POST',
        headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
        body: JSON.stringify({
          reference: orderReference,
          amount_pesos: Number(formData.get('amount_pesos')),
          method: formData.get('method'),
          external_reference: formData.get('external_reference'),
          note: formData.get('note'),
        }),
      });
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: 'Pending refund saved',
        message: `Refund details for ${orderReference} have been recorded.`,
      });
      refundDialog.close();
      await load();
    } catch (error) {
      state.textContent = error.message;
      state.classList.add('is-error');
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Refund details could not be saved',
        message: error.message,
      });
    } finally {
      refundSubmitting = false;
      submit.disabled = false;
      closeButton.disabled = false;
      cancelButton.disabled = false;
    }
  });

  document.getElementById('order-refund-dialog-close').addEventListener('click', () => {
    if (!refundSubmitting) refundDialog.close();
  });
  document.getElementById('order-refund-dialog-cancel').addEventListener('click', () => {
    if (!refundSubmitting) refundDialog.close();
  });
  refundDialog.addEventListener('cancel', (event) => {
    if (refundSubmitting) event.preventDefault();
  });
  refundDialog.addEventListener('close', () => {
    refundOrder = null;
    refundForm.reset();
  });
  refundDialog.addEventListener('click', (event) => {
    if (event.target === refundDialog && !refundSubmitting) refundDialog.close();
  });

  searchInput?.addEventListener('input', renderFilteredOrders);
  statusFilter?.addEventListener('change', renderFilteredOrders);
  load();
})();
