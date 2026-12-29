(() => {
  const endpoint = '../../../backend/api/admin/guests.php';
  const tableBody = document.getElementById('guest-table-body');
  const status = document.getElementById('guest-data-state');
  const search = document.getElementById('guest-search-input');
  const editPanel = document.getElementById('guest-edit-panel');
  const editForm = document.getElementById('guest-edit-form');
  let searchTimer;
  let editingGuestId = null;

  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });
  const date = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
  const nightCount = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 1 });

  function cell(text) {
    const td = document.createElement('td');
    td.textContent = text;
    return td;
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

  async function request(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (options.method && options.method !== 'GET') {
      headers['X-CSRF-Token'] = await getCsrfToken();
    }
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers,
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The guest account request failed.');
    }
    return result;
  }

  function resetForm() {
    editForm.reset();
    editingGuestId = null;
    editPanel.hidden = true;
  }

  function editGuest(guest) {
    editingGuestId = guest.id;
    document.getElementById('guest-first-name').value = guest.first_name;
    document.getElementById('guest-last-name').value = guest.last_name;
    document.getElementById('guest-email').value = guest.email;
    document.getElementById('guest-phone').value = guest.phone || '';
    document.getElementById('guest-edit-heading').textContent = `Edit: ${guest.first_name} ${guest.last_name}`;
    document.getElementById('guest-edit-state').textContent = '';
    editPanel.hidden = false;
    editPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function updateAccount(guest) {
    const isActive = !guest.is_active;
    if (!isActive && !window.confirm(
      `Deactivate ${guest.first_name} ${guest.last_name}'s account? Existing bookings and order history will remain saved.`
    )) return;
    try {
      const result = await request(
        `${endpoint}?id=${encodeURIComponent(guest.id)}`,
        isActive
          ? { method: 'PATCH', body: JSON.stringify({ is_active: true }) }
          : { method: 'DELETE' }
      );
      status.textContent = result.message;
      await load();
    } catch (error) {
      status.textContent = error.message;
      status.classList.add('is-error');
    }
  }

  async function load() {
    if (!tableBody) return;
    status.textContent = 'Loading guest accounts…';
    status.classList.remove('is-error');
    try {
      const params = new URLSearchParams({ search: search?.value.trim() || '' });
      const result = await request(`${endpoint}?${params}`);
      document.getElementById('guest-total-count').textContent = result.summary.total_guests;
      document.getElementById('guest-returning-count').textContent = result.summary.returning_guests;
      const averageStay = document.getElementById('guest-average-stay');
      const averageStayHint = document.getElementById('guest-average-stay-hint');
      const averageNights = Number(result.summary.average_nights);
      averageStay.replaceChildren();
      if (Number.isFinite(averageNights) && averageNights > 0) {
        averageStay.append(document.createTextNode(nightCount.format(averageNights)));
        const unit = document.createElement('small');
        unit.textContent = averageNights === 1 ? 'night' : 'nights';
        averageStay.append(unit);
        averageStayHint.textContent = 'Calculated from completed stays';
      } else {
        averageStay.textContent = '—';
        averageStayHint.textContent = 'No completed stays yet';
      }
      tableBody.replaceChildren();
      tableBody.hidden = false;
      if (!result.guests.length) {
        const row = document.createElement('tr');
        const empty = cell(search?.value.trim() ? 'No guest accounts match your search.' : 'No guest accounts are registered yet.');
        empty.className = 'data-empty';
        empty.colSpan = 8;
        row.append(empty);
        tableBody.append(row);
      } else {
        result.guests.forEach((guest) => {
          const row = document.createElement('tr');
          const identity = cell(`${guest.first_name} ${guest.last_name}`);
          identity.className = 'guest-name';
          const account = document.createElement('td');
          const accountStatus = document.createElement('span');
          accountStatus.className = `status ${guest.is_active ? 'active' : 'inactive'}`;
          accountStatus.textContent = guest.is_active ? 'Active' : 'Inactive';
          account.append(accountStatus);
          row.append(identity, cell(guest.email), cell(guest.phone || '—'),
            cell(`${guest.booking_count} bookings · ${guest.food_order_count} food orders`),
            cell(guest.last_visit ? date.format(new Date(`${guest.last_visit}T12:00:00+08:00`)) : '—'),
            cell(money.format(guest.verified_payment_total)),
            account);

          const actions = document.createElement('td');
          const buttons = document.createElement('div');
          buttons.className = 'guest-action-buttons';
          const edit = document.createElement('button');
          edit.type = 'button';
          edit.className = 'admin-button button-outline button-sm';
          edit.textContent = 'Edit contact';
          edit.addEventListener('click', () => editGuest(guest));
          const toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.className = 'admin-button button-outline button-sm';
          toggle.textContent = guest.is_active ? 'Deactivate' : 'Reactivate';
          toggle.addEventListener('click', () => updateAccount(guest));
          buttons.append(edit, toggle);
          actions.append(buttons);
          row.append(actions);
          tableBody.append(row);
        });
      }
      status.textContent = '';
    } catch (error) {
      tableBody.replaceChildren();
      status.textContent = error.message;
      status.classList.add('is-error');
      console.error('[Admin Guests]', error);
    }
  }

  editForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (editingGuestId === null) return;
    const button = document.getElementById('guest-edit-save');
    button.disabled = true;
    try {
      const result = await request(`${endpoint}?id=${encodeURIComponent(editingGuestId)}`, {
        method: 'PUT',
        body: JSON.stringify({
          first_name: document.getElementById('guest-first-name').value.trim(),
          last_name: document.getElementById('guest-last-name').value.trim(),
          email: document.getElementById('guest-email').value.trim(),
          phone: document.getElementById('guest-phone').value.trim(),
        }),
      });
      document.getElementById('guest-edit-state').textContent = result.message;
      resetForm();
      await load();
    } catch (error) {
      const message = document.getElementById('guest-edit-state');
      message.textContent = error.message;
      message.classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('guest-edit-cancel').addEventListener('click', resetForm);
  search?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(load, 250);
  });
  load();
})();
