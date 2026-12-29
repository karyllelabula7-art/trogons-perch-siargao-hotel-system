(() => {
  const endpoint = '../../../backend/api/admin/experiences.php';
  const form = document.getElementById('experience-form');
  const list = document.getElementById('experiences-list');
  const state = document.getElementById('experiences-state');
  const formState = document.getElementById('experience-form-state');
  const cancel = document.getElementById('experience-cancel');
  const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
  let experiences = [];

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
    if (!response.ok || !result.success) throw new Error(result.message || 'Experience update failed.');
    return result;
  }

  async function load() {
    try {
      const result = await request(endpoint);
      experiences = result.experiences;
      list.replaceChildren();
      if (!experiences.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 6;
        cell.className = 'data-empty';
        cell.textContent = 'No experiences saved yet. Add one above to publish it on the public page.';
        row.append(cell);
        list.append(row);
      } else {
        experiences.forEach((experience) => list.append(renderRow(experience)));
      }
      state.textContent = `${experiences.length} experience listing(s)`;
      state.classList.remove('is-error');
    } catch (error) {
      list.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin Experiences]', error);
    }
  }

  function renderRow(experience) {
    const row = document.createElement('tr');
    [
      experience.name,
      experience.category,
      experience.duration,
      money.format(experience.price_pesos),
      experience.status === 'active' ? 'Published' : 'Archived',
    ].forEach((value) => {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    });
    const actions = document.createElement('td');
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'admin-button button-outline';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => editExperience(experience));
    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'admin-button button-outline';
    visibility.textContent = experience.status === 'active' ? 'Archive' : 'Publish';
    visibility.addEventListener('click', () => updateExperienceVisibility(experience, visibility));
    actions.append(edit, visibility);
    row.append(actions);
    return row;
  }

  function editExperience(experience) {
    Object.entries({
      id: experience.id,
      name: experience.name,
      category: experience.category,
      description: experience.description,
      duration: experience.duration,
      price_pesos: experience.price_pesos,
      image_file: experience.image_path ? experience.image_path.split('/').pop() : '',
      status: experience.status,
      sort_order: experience.sort_order,
    }).forEach(([name, value]) => { form.elements.namedItem(name).value = value; });
    window.refreshAdminContainedSelect(form.elements.namedItem('status'));
    form.querySelector('button[type="submit"]').textContent = 'Update experience';
    document.getElementById('experience-form-heading').textContent = 'Edit experience';
    cancel.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function updateExperienceVisibility(experience, button) {
    const status = experience.status === 'active' ? 'inactive' : 'active';
    const action = status === 'active' ? 'publish' : 'archive';
    if (!window.confirm(`${action === 'archive' ? 'Archive' : 'Publish'} "${experience.name}"? ${action === 'archive' ? 'The record will be kept and hidden from public listings.' : 'It will appear in public listings again.'}`)) return;
    button.disabled = true;
    try {
      await request(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({ id: experience.id, status }),
      });
      formState.textContent = status === 'active' ? 'Experience published.' : 'Experience archived.';
      await load();
    } catch (error) {
      formState.textContent = error.message;
      console.error('[Admin Experience Visibility]', error);
    } finally {
      button.disabled = false;
    }
  }

  function resetForm() {
    form.reset();
    form.elements.namedItem('id').value = '';
    form.elements.namedItem('sort_order').value = '0';
    window.refreshAdminContainedSelect(form.elements.namedItem('status'));
    form.querySelector('button[type="submit"]').textContent = 'Save experience';
    document.getElementById('experience-form-heading').textContent = 'Add an experience';
    cancel.hidden = true;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const id = form.elements.namedItem('id').value;
    const data = Object.fromEntries(new FormData(form).entries());
    data.price_pesos = Number(data.price_pesos);
    data.sort_order = Number(data.sort_order);
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    formState.textContent = 'Saving experience…';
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
      console.error('[Admin Experience Save]', error);
    } finally {
      button.disabled = false;
    }
  });

  cancel.addEventListener('click', resetForm);
  load();
})();
