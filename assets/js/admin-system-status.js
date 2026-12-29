(() => {
  const endpoint = '../../../backend/api/admin/system-status.php';
  const state = document.getElementById('system-status-state');
  const grid = document.getElementById('system-status-grid');
  const refresh = document.getElementById('system-status-refresh');
  let loading = false;
  const labels = {
    ready: 'Ready',
    needs_setup: 'Needs setup',
    not_configured: 'Not configured',
  };

  async function load() {
    if (loading) return;
    loading = true;
    refresh.disabled = true;
    refresh.querySelector('span').textContent = 'Checking…';
    grid.setAttribute('aria-busy', 'true');
    state.textContent = 'Checking system configuration…';
    state.classList.remove('is-error');
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'System status could not be loaded.');
      grid.replaceChildren();
      Object.values(result.components).forEach((component) => {
        const card = document.createElement('article');
        card.className = 'admin-panel system-status-card';
        const title = document.createElement('h2');
        title.textContent = component.label;
        const status = document.createElement('strong');
        status.className = `system-status-value is-${component.status}`;
        status.textContent = labels[component.status] || 'Unknown';
        card.append(title, status);
        if (component.mode) {
          const mode = document.createElement('p');
          mode.textContent = `Mode: ${component.mode}`;
          card.append(mode);
        }
        grid.append(card);
      });
      state.textContent = 'Configuration checks completed. Credentials are not shown.';
      state.classList.remove('is-error');
    } catch (error) {
      grid.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin System Setup]', error);
    } finally {
      loading = false;
      refresh.disabled = false;
      refresh.querySelector('span').textContent = 'Refresh';
      grid.setAttribute('aria-busy', 'false');
    }
  }

  refresh.addEventListener('click', load);
  load();
})();
