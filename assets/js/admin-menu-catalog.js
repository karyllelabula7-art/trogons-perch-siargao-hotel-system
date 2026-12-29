(() => {
  const apiUrl = '../../../backend/api/admin/menu-catalog.php';
  const form = document.getElementById('menu-catalog-form');
  const list = document.getElementById('menu-catalog-list');
  const state = document.getElementById('menu-catalog-state');
  const heading = document.getElementById('menu-form-heading');
  const saveButton = document.getElementById('menu-save-button');
  const cancelButton = document.getElementById('menu-cancel-edit');
  const searchInput = document.getElementById('menu-catalog-search');
  const visibilityFilter = document.getElementById('menu-catalog-visibility');
  const filterCount = document.getElementById('menu-catalog-filter-count');
  const fields = {
    category: document.getElementById('menu-category'),
    name: document.getElementById('menu-name'),
    display_price: document.getElementById('menu-price'),
    order_option: document.getElementById('menu-order-option'),
    tag: document.getElementById('menu-tag'),
    image_key: document.getElementById('menu-image'),
    description: document.getElementById('menu-description'),
  };
  let items = [];
  let editingId = null;

  function setMessage(message, isError = false) {
    state.textContent = message;
    state.classList.toggle('is-error', isError);
  }

  async function request(url, options = {}) {
    const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}) };
    if (options.method && options.method !== 'GET') {
      headers['X-CSRF-Token'] = sessionStorage.getItem('tp_csrf_token') || '';
    }
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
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
      throw new Error(result.message || 'The menu catalog request failed.');
    }
    return result;
  }

  function cell(text) {
    const node = document.createElement('td');
    node.textContent = text || '—';
    return node;
  }

  function render() {
    const searchTerm = searchInput?.value.trim().toLocaleLowerCase() || '';
    const visibility = visibilityFilter?.value || '';
    const visibleItems = items.filter((item) => {
      if (visibility === 'published' && !item.is_active) return false;
      if (visibility === 'archived' && item.is_active) return false;
      return `${item.name} ${item.category} ${item.tag || ''} ${item.order_option || ''}`
        .toLocaleLowerCase()
        .includes(searchTerm);
    });
    filterCount.textContent = `${visibleItems.length} of ${items.length} item(s)`;
    if (visibleItems.length === 0) {
      const row = document.createElement('tr');
      const empty = cell(items.length
        ? 'No menu items match the selected search and visibility.'
        : 'No admin-managed food items have been added yet.');
      empty.colSpan = 5;
      empty.className = 'data-empty';
      row.append(empty);
      list.replaceChildren(row);
      return;
    }

    list.replaceChildren(...visibleItems.map((item) => {
      const row = document.createElement('tr');
      row.append(cell(`${item.name}${item.order_option ? ` (${item.order_option})` : ''}${item.description ? `\n${item.description}` : ''}`));
      row.append(cell(item.category));
      row.append(cell(item.display_price.replace(/^PHP\s+/, '₱')));
      row.append(cell(item.is_active ? 'Published' : 'Archived'));
      const actions = document.createElement('td');
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'admin-button button-soft';
      edit.textContent = 'Edit';
      edit.addEventListener('click', () => startEdit(item));
      const visibility = document.createElement('button');
      visibility.type = 'button';
      visibility.className = 'admin-button button-outline';
      visibility.textContent = item.is_active ? 'Archive' : 'Publish';
      visibility.addEventListener('click', () => updateVisibility(item));
      actions.append(edit, visibility);
      row.append(actions);
      return row;
    }));
  }

  function resetForm() {
    form.reset();
    editingId = null;
    heading.textContent = 'Add a food item';
    saveButton.textContent = 'Add item';
    cancelButton.hidden = true;
  }

  function startEdit(item) {
    editingId = item.id;
    Object.entries(fields).forEach(([name, field]) => {
      field.value = name === 'display_price'
        ? (item[name] || '').replace(/^PHP\s+/, '₱')
        : (item[name] || '');
    });
    heading.textContent = `Edit: ${item.name}`;
    saveButton.textContent = 'Save changes';
    cancelButton.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function load(successMessage = '') {
    try {
      const result = await request(apiUrl);
      items = result.items;
      render();
      setMessage(successMessage);
    } catch (error) {
      setMessage(error.message, true);
      const row = document.createElement('tr');
      const message = cell('Could not load menu items. Check the database migration and reload.');
      message.colSpan = 5;
      row.append(message);
      list.replaceChildren(row);
    }
  }

  async function updateVisibility(item) {
    try {
      await request(`${apiUrl}?id=${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      await load(item.is_active ? 'Menu item archived.' : 'Menu item published.');
    } catch (error) {
      setMessage(error.message, true);
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    const isEditing = editingId !== null;
    const body = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, field.value.trim()]));
    try {
      await request(editingId ? `${apiUrl}?id=${editingId}` : apiUrl, {
        method: isEditing ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      resetForm();
      await load(isEditing ? 'Menu item updated.' : 'Menu item added.');
    } catch (error) {
      setMessage(error.message, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  cancelButton.addEventListener('click', resetForm);
  searchInput?.addEventListener('input', render);
  visibilityFilter?.addEventListener('change', render);
  load();
})();
