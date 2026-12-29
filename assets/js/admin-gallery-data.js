(() => {
  const endpoint = '../../../backend/api/admin/gallery.php';
  const form = document.getElementById('gallery-form');
  const list = document.getElementById('gallery-list');
  const state = document.getElementById('gallery-state');
  const formState = document.getElementById('gallery-form-state');
  const cancel = document.getElementById('gallery-cancel');
  let mediaItems = [];

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.method && options.method !== 'GET'
          ? { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' }
          : {}),
      },
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Gallery update failed.');
    return result;
  }

  async function load() {
    try {
      const result = await request(endpoint);
      mediaItems = result.media;
      list.replaceChildren();
      if (!mediaItems.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 6;
        cell.className = 'data-empty';
        cell.textContent = 'No gallery images saved yet. Add one above to show it publicly.';
        row.append(cell);
        list.append(row);
      } else {
        mediaItems.forEach((item) => list.append(renderRow(item)));
      }
      state.textContent = `${mediaItems.length} saved gallery image(s)`;
      state.classList.remove('is-error');
    } catch (error) {
      list.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin Gallery]', error);
    }
  }

  function renderRow(item) {
    const row = document.createElement('tr');
    const previewCell = document.createElement('td');
    const image = document.createElement('img');
    image.src = `../../../${item.image_path}`;
    image.alt = item.alt_text;
    image.width = 64;
    image.height = 48;
    image.loading = 'lazy';
    previewCell.append(image);
    row.append(previewCell);
    [item.title, item.alt_text, item.category, item.is_published ? 'Published' : 'Archived / unpublished', item.sort_order]
      .forEach((value) => {
        const cell = document.createElement('td');
        cell.textContent = String(value);
        row.append(cell);
      });
    const actions = document.createElement('td');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'admin-button button-outline';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => editItem(item));
    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'admin-button button-outline';
    visibility.textContent = item.is_published ? 'Archive' : 'Publish';
    visibility.addEventListener('click', () => updateVisibility(item, visibility));
    actions.append(edit, visibility);
    row.append(actions);
    return row;
  }

  function editItem(item) {
    Object.entries({
      id: item.id,
      title: item.title,
      alt_text: item.alt_text,
      category: item.category,
      image_file: item.image_path.split('/').pop(),
      is_published: String(item.is_published),
      sort_order: item.sort_order,
    }).forEach(([name, value]) => { form.elements.namedItem(name).value = value; });
    window.refreshAdminContainedSelect(form.elements.namedItem('is_published'));
    form.querySelector('button[type="submit"]').textContent = 'Update image';
    document.getElementById('gallery-form-heading').textContent = 'Edit gallery image';
    cancel.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function updateVisibility(item, button) {
    const isPublished = !item.is_published;
    if (!window.confirm(`${isPublished ? 'Publish' : 'Archive'} "${item.title}"? ${isPublished ? 'It will appear in the public gallery.' : 'The record will be kept and hidden from the public gallery.'}`)) return;
    button.disabled = true;
    try {
      const result = await request(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({ id: item.id, is_published: isPublished }),
      });
      formState.textContent = result.message;
      await load();
    } catch (error) {
      formState.textContent = error.message;
      console.error('[Admin Gallery Visibility]', error);
    } finally {
      button.disabled = false;
    }
  }

  function resetForm() {
    form.reset();
    form.elements.namedItem('id').value = '';
    form.elements.namedItem('sort_order').value = '0';
    window.refreshAdminContainedSelect(form.elements.namedItem('is_published'));
    form.querySelector('button[type="submit"]').textContent = 'Save image';
    document.getElementById('gallery-form-heading').textContent = 'Add a gallery image';
    cancel.hidden = true;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const id = form.elements.namedItem('id').value;
    const data = Object.fromEntries(new FormData(form).entries());
    data.sort_order = Number(data.sort_order);
    data.is_published = data.is_published === 'true';
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    formState.textContent = 'Saving gallery image…';
    try {
      const result = await request(endpoint, {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(data),
      });
      resetForm();
      formState.textContent = result.message;
      await load();
    } catch (error) {
      formState.textContent = error.message;
      console.error('[Admin Gallery Save]', error);
    } finally {
      button.disabled = false;
    }
  });

  cancel.addEventListener('click', resetForm);
  load();
})();
