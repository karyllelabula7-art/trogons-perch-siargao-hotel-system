(() => {
  const apiBase = '../../../backend/api/admin/';
  const pageState = document.getElementById('accommodation-state');
  const typesList = document.getElementById('types-list');
  const unitsList = document.getElementById('units-list');
  const ratesList = document.getElementById('rates-list');
  const typeForm = document.getElementById('type-form');
  const unitForm = document.getElementById('unit-form');
  const rateForm = document.getElementById('rate-form');
  const typeSelects = [document.getElementById('unit-type'), document.getElementById('rate-type')];
  const records = { types: [], units: [], rates: [] };

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function setMessage(target, message, isError = false) {
    target.textContent = message;
    target.classList.toggle('is-error', isError);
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

  async function request(path, options = {}) {
    const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}) };
    if (options.method && options.method !== 'GET') {
      headers['X-CSRF-Token'] = await getCsrfToken();
    }
    const response = await fetch(apiBase + path, {
      credentials: 'same-origin',
      ...options,
      headers: { ...headers, ...options.headers },
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(`The server returned an unreadable response (${response.status}).`);
    }
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The request could not be completed.');
    }
    return result;
  }

  function fillTypeOptions() {
    const types = records.types;
    typeSelects.forEach((select) => {
      const selected = select.value;
      select.replaceChildren(new Option(types.length ? 'Select an accommodation type' : 'Create a type first', ''));
      types.forEach((type) => select.add(new Option(`${type.name} · ${type.status}`, String(type.id))));
      select.value = types.some((type) => String(type.id) === selected) ? selected : '';
      select.disabled = types.length === 0;
    });
  }

  function emptyRow(tbody, columns, message) {
    const row = element('tr');
    const cell = element('td', message);
    cell.colSpan = columns;
    row.append(cell);
    tbody.replaceChildren(row);
  }

  function renderTypes() {
    if (!records.types.length) {
      emptyRow(typesList, 8, 'No accommodation types have been saved yet.');
      return;
    }
    const rows = records.types.map((type) => {
      const row = element('tr');
      [
        `${type.name}\n${type.slug}`,
        type.category,
        `${type.max_guests} guests`,
        type.status.replaceAll('_', ' '),
        String(type.active_units),
        type.description || '—',
        type.cover_image || '—',
      ].forEach((value) => row.append(element('td', value)));
      const action = element('td');
      const edit = element('button', 'Edit', 'admin-button button-outline button-sm');
      edit.type = 'button';
      edit.dataset.editType = String(type.id);
      const archive = element('button', 'Archive', 'admin-button button-outline button-sm');
      archive.type = 'button';
      archive.dataset.archiveType = String(type.id);
      archive.disabled = type.status === 'archived';
      action.append(edit, archive);
      row.append(action);
      return row;
    });
    typesList.replaceChildren(...rows);
  }

  function renderUnits() {
    if (!records.units.length) {
      emptyRow(unitsList, 4, 'No physical units have been saved yet.');
      return;
    }
    const rows = records.units.map((unit) => {
      const row = element('tr');
      [unit.accommodation_name, unit.unit_code, unit.status].forEach((value) => row.append(element('td', value)));
      const action = element('td');
      const edit = element('button', 'Edit', 'admin-button button-outline button-sm');
      edit.type = 'button';
      edit.dataset.editUnit = String(unit.id);
      const deactivate = element('button', 'Deactivate', 'admin-button button-outline button-sm');
      deactivate.type = 'button';
      deactivate.dataset.deactivateUnit = String(unit.id);
      deactivate.disabled = unit.status === 'inactive';
      action.append(edit, deactivate);
      row.append(action);
      return row;
    });
    unitsList.replaceChildren(...rows);
  }

  function renderRates() {
    if (!records.rates.length) {
      emptyRow(ratesList, 5, 'No nightly rates have been saved yet.');
      return;
    }
    const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
    const rows = records.rates.map((rate) => {
      const row = element('tr');
      [
        rate.accommodation_name,
        rate.stay_date,
        money.format(rate.amount_pesos),
        rate.is_active ? 'Active' : 'Archived',
      ].forEach((value) => row.append(element('td', value)));
      const action = element('td');
      const edit = element('button', 'Edit', 'admin-button button-outline button-sm');
      edit.type = 'button';
      edit.dataset.editRate = String(rate.id);
      const visibility = element('button', rate.is_active ? 'Archive' : 'Restore', 'admin-button button-outline button-sm');
      visibility.type = 'button';
      visibility.dataset.toggleRate = String(rate.id);
      action.append(edit, visibility);
      row.append(action);
      return row;
    });
    ratesList.replaceChildren(...rows);
  }

  async function load() {
    try {
      setMessage(pageState, 'Loading saved inventory…');
      const [typesData, unitsData, ratesData] = await Promise.all([
        request('accommodations.php'),
        request('units.php'),
        request('rates.php'),
      ]);
      records.types = typesData.accommodations;
      records.units = unitsData.units;
      records.rates = ratesData.rates;
      fillTypeOptions();
      renderTypes();
      renderUnits();
      renderRates();
      setMessage(pageState, `${records.types.length} type(s) · ${records.units.length} unit(s) · ${records.rates.length} date-specific rate(s) loaded from the database.`);
    } catch (error) {
      emptyRow(typesList, 8, 'Accommodation types could not be loaded.');
      emptyRow(unitsList, 4, 'Physical units could not be loaded.');
      emptyRow(ratesList, 5, 'Nightly rates could not be loaded.');
      setMessage(pageState, error.message, true);
      console.error('[Admin Accommodations]', error);
    }
  }

  function resetTypeForm() {
    typeForm.reset();
    document.getElementById('type-id').value = '';
    document.getElementById('type-status').value = 'draft';
    document.getElementById('type-submit').textContent = 'Save accommodation type';
    document.getElementById('type-cancel').hidden = true;
    document.getElementById('type-form-heading').textContent = 'Accommodation type';
  }

  function resetUnitForm() {
    unitForm.reset();
    document.getElementById('unit-id').value = '';
    document.getElementById('unit-status').value = 'active';
    document.getElementById('unit-submit').textContent = 'Add physical unit';
    document.getElementById('unit-cancel').hidden = true;
    document.getElementById('unit-form-heading').textContent = 'Physical unit';
  }

  function resetRateForm() {
    rateForm.reset();
    document.getElementById('rate-id').value = '';
    document.getElementById('rate-submit').textContent = 'Save nightly rate';
    document.getElementById('rate-cancel').hidden = true;
    document.getElementById('rate-form-heading').textContent = 'Nightly rate';
  }

  function editType(id) {
    const type = records.types.find((item) => item.id === id);
    if (!type) return;
    document.getElementById('type-id').value = String(type.id);
    document.getElementById('type-name').value = type.name;
    document.getElementById('type-slug').value = type.slug;
    document.getElementById('type-category').value = type.category;
    document.getElementById('type-capacity').value = String(type.max_guests);
    document.getElementById('type-status').value = type.status;
    document.getElementById('type-cover').value = type.cover_image || '';
    document.getElementById('type-description').value = type.description || '';
    document.getElementById('type-submit').textContent = 'Update accommodation type';
    document.getElementById('type-cancel').hidden = false;
    document.getElementById('type-form-heading').textContent = `Edit: ${type.name}`;
    typeForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function editUnit(id) {
    const unit = records.units.find((item) => item.id === id);
    if (!unit) return;
    document.getElementById('unit-id').value = String(unit.id);
    document.getElementById('unit-type').value = String(unit.accommodation_type_id);
    document.getElementById('unit-code').value = unit.unit_code;
    document.getElementById('unit-status').value = unit.status;
    document.getElementById('unit-submit').textContent = 'Update physical unit';
    document.getElementById('unit-cancel').hidden = false;
    document.getElementById('unit-form-heading').textContent = `Edit unit: ${unit.unit_code}`;
    unitForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function editRate(id) {
    const rate = records.rates.find((item) => item.id === id);
    if (!rate) return;
    document.getElementById('rate-id').value = String(rate.id);
    document.getElementById('rate-type').value = String(rate.accommodation_type_id);
    document.getElementById('rate-date').value = rate.stay_date;
    document.getElementById('rate-amount').value = String(rate.amount_pesos);
    document.getElementById('rate-submit').textContent = 'Update nightly rate';
    document.getElementById('rate-cancel').hidden = false;
    document.getElementById('rate-form-heading').textContent = `Edit rate: ${rate.accommodation_name} · ${rate.stay_date}`;
    rateForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.getElementById('type-cancel').addEventListener('click', resetTypeForm);
  document.getElementById('unit-cancel').addEventListener('click', resetUnitForm);
  document.getElementById('rate-cancel').addEventListener('click', resetRateForm);

  typesList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-edit-type]');
    if (button) editType(Number(button.dataset.editType));
  });
  typesList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-archive-type]');
    if (!button) return;
    const type = records.types.find((item) => item.id === Number(button.dataset.archiveType));
    if (!type || !window.confirm(`Archive “${type.name}”? It will stop appearing in public room choices.`)) return;
    button.disabled = true;
    try {
      const result = await request(`accommodations.php?id=${encodeURIComponent(type.id)}`, { method: 'DELETE' });
      setMessage(pageState, result.message);
      await load();
    } catch (error) {
      setMessage(pageState, error.message, true);
      button.disabled = false;
    }
  });
  unitsList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-edit-unit]');
    if (button) editUnit(Number(button.dataset.editUnit));
  });
  unitsList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-deactivate-unit]');
    if (!button) return;
    const unit = records.units.find((item) => item.id === Number(button.dataset.deactivateUnit));
    if (!unit || !window.confirm(`Deactivate unit “${unit.unit_code}”? Existing reservations remain in history.`)) return;
    button.disabled = true;
    try {
      const result = await request(`units.php?id=${encodeURIComponent(unit.id)}`, { method: 'DELETE' });
      setMessage(pageState, result.message);
      await load();
    } catch (error) {
      setMessage(pageState, error.message, true);
      button.disabled = false;
    }
  });
  ratesList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-edit-rate]');
    if (button) editRate(Number(button.dataset.editRate));
  });
  ratesList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-toggle-rate]');
    if (!button) return;
    const rate = records.rates.find((item) => item.id === Number(button.dataset.toggleRate));
    if (!rate) return;
    const isActive = !rate.is_active;
    const action = isActive ? 'restore' : 'archive';
    if (!window.confirm(`${action === 'archive' ? 'Archive' : 'Restore'} the ${rate.stay_date} rate for ${rate.accommodation_name}? ${action === 'archive' ? 'New bookings will no longer use it; existing reservation totals remain unchanged.' : 'It will be used for new bookings.'}`)) return;
    button.disabled = true;
    try {
      const result = await request(`rates.php?id=${encodeURIComponent(rate.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: isActive }),
      });
      setMessage(pageState, result.message);
      await load();
    } catch (error) {
      setMessage(pageState, error.message, true);
      button.disabled = false;
    }
  });

  typeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('type-id').value;
    const button = document.getElementById('type-submit');
    button.disabled = true;
    try {
      const result = await request(`accommodations.php${id ? `?id=${encodeURIComponent(id)}` : ''}`, {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: document.getElementById('type-name').value.trim(),
          slug: document.getElementById('type-slug').value.trim(),
          category: document.getElementById('type-category').value.trim(),
          max_guests: Number(document.getElementById('type-capacity').value),
          status: document.getElementById('type-status').value,
          cover_image: document.getElementById('type-cover').value.trim(),
          description: document.getElementById('type-description').value.trim(),
        }),
      });
      setMessage(document.getElementById('type-state'), result.message);
      resetTypeForm();
      await load();
    } catch (error) {
      setMessage(document.getElementById('type-state'), error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  unitForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('unit-id').value;
    const button = document.getElementById('unit-submit');
    button.disabled = true;
    try {
      const result = await request(`units.php${id ? `?id=${encodeURIComponent(id)}` : ''}`, {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({
          accommodation_type_id: Number(document.getElementById('unit-type').value),
          unit_code: document.getElementById('unit-code').value.trim(),
          status: document.getElementById('unit-status').value,
        }),
      });
      setMessage(document.getElementById('unit-state'), result.message);
      resetUnitForm();
      await load();
    } catch (error) {
      setMessage(document.getElementById('unit-state'), error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  rateForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = document.getElementById('rate-id').value;
    const button = document.getElementById('rate-submit');
    button.disabled = true;
    try {
      const result = await request(`rates.php${id ? `?id=${encodeURIComponent(id)}` : ''}`, {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify({
          accommodation_type_id: Number(document.getElementById('rate-type').value),
          stay_date: document.getElementById('rate-date').value,
          amount_pesos: Number(document.getElementById('rate-amount').value),
        }),
      });
      setMessage(document.getElementById('rate-state'), result.message);
      resetRateForm();
      await load();
    } catch (error) {
      setMessage(document.getElementById('rate-state'), error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  resetTypeForm();
  resetUnitForm();
  resetRateForm();
  load();
})();
