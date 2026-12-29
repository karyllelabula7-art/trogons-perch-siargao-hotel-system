(() => {
  if (window.TrogonsToast) return;

  const maxVisible = 3;
  const durations = {
    success: 5000,
    info: 8000,
    warning: null,
    error: null,
    saved: 5000,
    progress: null,
  };
  const icons = {
    success: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
    info: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/><path d="M8 11h8m-8 4h5"/>',
    warning: '<path d="M12 3 2.7 20h18.6L12 3Z"/><path d="M12 9v5m0 3h.01"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
    saved: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    progress: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>',
  };
  const entries = new Map();
  const queuedIds = [];
  let region = null;
  let nextId = 0;

  function getRegion() {
    if (region?.isConnected) return region;
    region = document.createElement('section');
    region.className = 'tp-toast-region';
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', 'Notifications');
    document.body.append(region);
    return region;
  }

  function clearTimer(entry) {
    if (entry.timer) window.clearTimeout(entry.timer);
    entry.timer = null;
  }

  function resumeTimer(entry) {
    if (!entry.visible || entry.remaining === null || entry.timer) return;
    entry.startedAt = Date.now();
    entry.timer = window.setTimeout(() => dismiss(entry.id), entry.remaining);
  }

  function pauseTimer(entry) {
    if (!entry.timer) return;
    clearTimer(entry);
    entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
  }

  function isToastType(type) {
    return Object.prototype.hasOwnProperty.call(durations, type);
  }

  function normalizeAction(action) {
    if (action === null || action === undefined) return null;
    if (!action || typeof action !== 'object' || Array.isArray(action)) {
      throw new TypeError('Toast actions must be an object.');
    }
    const label = String(action.label || '').trim();
    const href = typeof action.href === 'string' ? action.href.trim() : '';
    const onClick = action.onClick;
    if (!label || Boolean(href) === (typeof onClick === 'function')) {
      throw new TypeError('Toast actions need a label and either an href or onClick handler.');
    }
    return href ? { label, href } : { label, onClick };
  }

  function makeAction(entry, toast) {
    const action = entry.action;
    if (!action) return null;

    const control = document.createElement(action.href ? 'a' : 'button');
    control.className = 'tp-toast__action';
    control.textContent = String(action.label);
    if (action.href) {
      control.href = action.href;
    } else {
      control.type = 'button';
      control.addEventListener('click', async (event) => {
        control.disabled = true;
        try {
          await action.onClick(event);
          dismiss(entry.id);
        } catch (error) {
          console.error('[Trogons Toast] Action failed:', error);
          show({
            type: 'error',
            title: 'Action could not be completed',
            message: error instanceof Error ? error.message : 'Please try again.',
          });
          control.disabled = false;
        }
      });
    }
    if (action.href) control.addEventListener('click', () => dismiss(entry.id));
    toast.append(control);
    return control;
  }

  function mount(entry) {
    const toast = document.createElement('article');
    toast.className = `tp-toast tp-toast--${entry.type}`;
    toast.setAttribute('role', entry.type === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', entry.type === 'error' ? 'assertive' : 'polite');

    const icon = document.createElement('span');
    icon.className = 'tp-toast__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[entry.type]}</svg>`;

    const copy = document.createElement('span');
    copy.className = 'tp-toast__copy';
    const title = document.createElement('strong');
    title.className = 'tp-toast__title';
    title.textContent = entry.title;
    copy.append(title);
    if (entry.message) {
      const message = document.createElement('span');
      message.className = 'tp-toast__message';
      message.textContent = entry.message;
      copy.append(message);
    }
    toast.append(icon, copy);

    if (entry.dismissible) {
      const close = document.createElement('button');
      close.className = 'tp-toast__close';
      close.type = 'button';
      close.setAttribute('aria-label', 'Dismiss notification');
      close.textContent = '×';
      close.addEventListener('click', () => dismiss(entry.id));
      toast.append(close);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'tp-toast__close-spacer';
      toast.append(spacer);
    }

    makeAction(entry, toast);
    if (entry.type === 'progress') {
      const progress = document.createElement('span');
      progress.className = 'tp-toast__progress';
      progress.setAttribute('aria-hidden', 'true');
      progress.append(document.createElement('span'));
      toast.append(progress);
    }

    toast.addEventListener('mouseenter', () => pauseTimer(entry));
    toast.addEventListener('mouseleave', () => resumeTimer(entry));
    toast.addEventListener('focusin', () => pauseTimer(entry));
    toast.addEventListener('focusout', (event) => {
      if (!toast.contains(event.relatedTarget)) resumeTimer(entry);
    });

    entry.element = toast;
    entry.visible = true;
    getRegion().prepend(toast);
    resumeTimer(entry);
  }

  function fillSlots() {
    let visibleCount = [...entries.values()].filter((entry) => entry.visible).length;
    while (visibleCount < maxVisible && queuedIds.length) {
      const next = entries.get(queuedIds.shift());
      if (!next || next.visible) continue;
      mount(next);
      visibleCount += 1;
    }
  }

  function show(options = {}) {
    if (!options || typeof options !== 'object') {
      throw new TypeError('Toast options must be an object.');
    }
    const type = options.type || 'info';
    if (!isToastType(type)) throw new TypeError(`Unsupported toast type: ${type}`);
    const title = String(options.title || '').trim();
    if (!title) throw new TypeError('Toast title is required.');

    const id = options.id || `tp-toast-${Date.now()}-${++nextId}`;
    if (entries.has(id)) throw new Error(`Toast id already exists: ${id}`);
    const duration = options.duration === undefined ? durations[type] : options.duration;
    if (duration !== null && (!Number.isFinite(duration) || duration < 0)) {
      throw new TypeError('Toast duration must be a non-negative number or null.');
    }
    const action = normalizeAction(options.action);
    const entry = {
      id,
      type,
      title,
      message: String(options.message || ''),
      action,
      dismissible: options.dismissible === undefined ? type !== 'progress' : Boolean(options.dismissible),
      remaining: duration,
      timer: null,
      startedAt: 0,
      visible: false,
      element: null,
    };
    entries.set(id, entry);
    if ([...entries.values()].filter((item) => item.visible).length < maxVisible) mount(entry);
    else queuedIds.push(id);
    return id;
  }

  function update(id, options = {}) {
    const entry = entries.get(id);
    if (!entry) return false;
    const type = options.type || entry.type;
    if (!isToastType(type)) throw new TypeError(`Unsupported toast type: ${type}`);
    const duration = options.duration === undefined ? durations[type] : options.duration;
    if (duration !== null && (!Number.isFinite(duration) || duration < 0)) {
      throw new TypeError('Toast duration must be a non-negative number or null.');
    }
    const action = options.action === undefined ? entry.action : normalizeAction(options.action);
    const title = options.title === undefined ? entry.title : String(options.title).trim();
    if (!title) throw new TypeError('Toast title is required.');
    clearTimer(entry);
    entry.type = type;
    entry.title = title;
    if (options.message !== undefined) entry.message = String(options.message);
    entry.action = action;
    if (options.dismissible !== undefined) entry.dismissible = Boolean(options.dismissible);
    else if (options.type) entry.dismissible = type !== 'progress';
    entry.remaining = duration;
    if (entry.visible) {
      entry.element?.remove();
      entry.element = null;
      entry.visible = false;
      mount(entry);
    }
    return true;
  }

  function dismiss(id) {
    const entry = entries.get(id);
    if (!entry) return false;
    clearTimer(entry);
    entry.element?.remove();
    entries.delete(id);
    const queuedIndex = queuedIds.indexOf(id);
    if (queuedIndex !== -1) queuedIds.splice(queuedIndex, 1);
    fillSlots();
    return true;
  }

  window.TrogonsToast = Object.freeze({ show, update, dismiss });
})();
