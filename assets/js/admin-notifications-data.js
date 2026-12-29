(() => {
  const endpoint = '../../../backend/api/admin/notifications.php';
  const layout = document.getElementById('notifications-layout');
  const state = document.getElementById('notifications-state');
  const refresh = document.getElementById('notifications-refresh');
  const date = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
  let loading = false;

  function notificationCategory(item) {
    if (item.target_type === 'reservation') return 'Reservation';
    if (item.target_type === 'menu_order') return 'Food order';
    if (item.target_type === 'transaction_message') return 'Guest message';
    if (item.target_type === 'inquiry') return 'Contact inquiry';
    return 'Activity';
  }

  function notificationAction(item) {
    if (item.target_type === 'reservation') return 'View reservation';
    if (item.target_type === 'menu_order') return 'View food order';
    if (item.target_type === 'transaction_message') return 'Open conversation';
    if (item.target_type === 'inquiry') return 'View inquiry';
    return 'View details';
  }

  function notificationUrl(item) {
    const reference = encodeURIComponent(item.reference || '');
    if (item.target_type === 'reservation') {
      return `../reservations/detail.html?reference=${reference}`;
    }
    if (item.target_type === 'menu_order') {
      return `../orders/orders.html?reference=${reference}`;
    }
    if (item.target_type === 'transaction_message') {
      const params = new URLSearchParams({
        type: item.transaction_type,
        id: String(item.transaction_id),
      });
      return `../messages/messages.html?${params}`;
    }
    if (item.target_type === 'inquiry') return '../messages/messages.html#inquiries-list';
    return '';
  }

  async function load() {
    if (loading) return;
    loading = true;
    refresh.disabled = true;
    refresh.querySelector('span').textContent = 'Refreshing…';
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Could not load notifications.');
      layout.replaceChildren();
      layout.hidden = false;
      state.classList.remove('is-error');
      try {
        window.markAdminNotificationsRead?.(result.notifications);
      } catch (error) {
        console.error('[Admin Notifications Read State]', error);
      }
      if (!result.notifications.length) {
        state.textContent = 'No booking, food order, guest message, or inquiry activity yet.';
        return;
      }
      result.notifications.forEach((item) => {
        const card = document.createElement('article');
        card.className = 'admin-panel notification-card';
        card.dataset.eventType = item.event_type || 'activity';
        const category = document.createElement('span');
        category.className = 'notification-category';
        category.textContent = notificationCategory(item);
        const title = document.createElement('h2');
        title.textContent = item.title;
        const description = document.createElement('p');
        description.textContent = item.description;
        const time = document.createElement('time');
        time.dateTime = item.created_at;
        time.textContent = date.format(new Date(item.created_at));
        card.append(category, title, description, time);
        const href = notificationUrl(item);
        if (href) {
          const action = document.createElement('a');
          action.className = 'admin-button button-outline button-sm';
          action.href = href;
          action.textContent = notificationAction(item);
          action.setAttribute('aria-label', `${notificationAction(item)}: ${item.title}`);
          card.append(action);
        }
        layout.append(card);
      });
      state.textContent = `${result.notifications.length} recent notification(s)`;
    } catch (error) {
      layout.replaceChildren();
      layout.hidden = false;
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Admin Notifications]', error);
    } finally {
      loading = false;
      refresh.disabled = false;
      refresh.querySelector('span').textContent = 'Refresh';
    }
  }
  refresh.addEventListener('click', load);
  load();
  window.setInterval(() => {
    if (!document.hidden) load();
  }, 30000);
})();
