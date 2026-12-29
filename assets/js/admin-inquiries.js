(() => {
  const apiUrl = '../../../backend/api/admin/inquiries.php';
  const state = document.querySelector('#inquiries-state');
  const list = document.querySelector('#inquiries-list');
  const statuses = ['new', 'in_progress', 'responded', 'closed'];

  function cell(text) {
    const element = document.createElement('td');
    element.textContent = text || '—';
    return element;
  }

  async function request(options = {}) {
    const response = await fetch(apiUrl, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(`The inquiry service returned an unreadable response (${response.status}).`);
    }
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The inquiry request failed.');
    }
    return result;
  }

  function createRow(inquiry) {
    const row = document.createElement('tr');
    const date = new Intl.DateTimeFormat('en-PH', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Manila',
    }).format(new Date(`${inquiry.created_at.replace(' ', 'T')}Z`));
    row.append(cell(`${inquiry.name}\n${inquiry.email}${inquiry.phone ? `\n${inquiry.phone}` : ''}`));
    row.append(cell(inquiry.subject));
    row.append(cell(inquiry.message));
    row.append(cell(date));

    const action = document.createElement('td');
    const dropdown = document.createElement('div');
    dropdown.className = 'admin-contained-select inquiry-status-dropdown';
    dropdown.dataset.adminContainedSelect = '';
    dropdown.dataset.label = `Update inquiry from ${inquiry.name}`;
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Update inquiry from ${inquiry.name}`);
    statuses.forEach((value) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value.replaceAll('_', ' ');
      option.selected = value === inquiry.status;
      select.append(option);
    });
    dropdown.append(select);
    window.initializeAdminContainedSelect(dropdown);
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'btn btn-outline btn-sm';
    save.textContent = 'Save';
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        await request({
          method: 'PATCH',
          headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
          body: JSON.stringify({ id: inquiry.id, status: select.value }),
        });
        await load();
      } catch (error) {
        state.textContent = error.message;
        state.classList.add('is-error');
        save.disabled = false;
      }
    });
    action.append(dropdown, save);
    row.append(action);
    return row;
  }

  async function load() {
    try {
      const result = await request();
      list.replaceChildren();
      if (result.inquiries.length === 0) {
        const row = document.createElement('tr');
        const empty = cell('No inquiries have been submitted yet.');
        empty.colSpan = 5;
        empty.className = 'data-empty';
        row.append(empty);
        list.append(row);
      } else {
        list.append(...result.inquiries.map(createRow));
      }
      state.textContent = `${result.inquiries.length} inquiry record(s). Update statuses here; reply to guests using the email in each record.`;
      state.classList.remove('is-error');
    } catch (error) {
      list.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin Inquiries]', error);
    }
  }

  load();
})();
