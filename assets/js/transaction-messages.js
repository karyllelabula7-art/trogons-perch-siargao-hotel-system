(() => {
  const root = document.querySelector('[data-transaction-messages]');
  if (!root) return;

  const endpoint = root.dataset.endpoint;
  const role = root.dataset.role;
  const appRoot = new URL('../../../', new URL(endpoint, window.location.href));
  const search = root.querySelector('[data-thread-search]');
  const threadList = root.querySelector('[data-thread-list]');
  const threadState = root.querySelector('[data-thread-state]');
  const header = root.querySelector('[data-thread-header]');
  const messages = root.querySelector('[data-thread-messages]');
  const form = root.querySelector('[data-message-form]');
  const input = root.querySelector('[data-message-input]');
  const status = root.querySelector('[data-message-status]');
  const submit = root.querySelector('[data-message-submit]');
  const date = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  });
  const legacyMenuImages = {
    'breakfast-bacon-benedict': 'assets/images/menu/breakfast-bacon-bene.jpg',
    'breakfast-salmon-benedict': 'assets/images/menu/breakfast-salmon-bene.jpg',
    'breakfast-english': 'assets/images/menu/breakfast-english.jpg',
    'breakfast-tropical-fruit': 'assets/images/menu/breakfast-fruit-platter.jpg',
    'pizza-four-cheese': 'assets/images/menu/pizza-four-cheese.jpg',
    'pizza-margherita': 'assets/images/menu/pizza-margherita.jpg',
    'special-octopus-carpaccio': 'assets/images/f2.jpg',
    'salad-burrata': 'assets/images/f3.jpg',
    'crudo-salmon-tartare': 'assets/images/f6.jpg',
    'crudo-tuna-carpaccio': 'assets/images/f8.jpg',
    'crudo-beef-carpaccio': 'assets/images/f7.jpg',
  };
  let threads = [];
  let selected = null;
  let loading = false;
  const lastIncomingMessageIds = new Map();

  function formatDate(value) {
    return date.format(new Date(`${String(value).replace(' ', 'T')}Z`));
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
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error(`The message service returned an unreadable response (${response.status}).`);
    }
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'The transaction message request failed.');
    }
    return result;
  }

  function threadLabel(thread) {
    const transaction = thread.type === 'reservation' ? 'Booking' : 'Food order';
    const title = thread.type === 'reservation' ? thread.title : 'Food order';
    return `${transaction} ${thread.reference} · ${title}`;
  }

  function trustedProfileImageUrl(value) {
    if (typeof value !== 'string' || value.length > 2048) return '';
    try {
      if (value.startsWith('uploads/profile/')) {
        const url = new URL(value, appRoot);
        const uploadPrefix = new URL('uploads/profile/', appRoot).pathname;
        const filename = url.pathname.startsWith(uploadPrefix)
          ? url.pathname.slice(uploadPrefix.length)
          : '';
        return url.origin === window.location.origin &&
          !url.search &&
          !url.hash &&
          /^[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(filename)
          ? url.href
          : '';
      }

      const url = new URL(value);
      const trustedHosts = new Set([
        'lh3.googleusercontent.com',
        'lh4.googleusercontent.com',
        'lh5.googleusercontent.com',
        'lh6.googleusercontent.com',
        'graph.facebook.com',
        'platform-lookaside.fbsbx.com',
      ]);
      return url.protocol === 'https:' &&
        !url.username &&
        !url.password &&
        trustedHosts.has(url.hostname.toLowerCase())
        ? url.href
        : '';
    } catch {
      return '';
    }
  }

  function profileAvatar(imageValue, name, className) {
    const avatar = document.createElement('span');
    avatar.className = className;
    avatar.setAttribute('aria-hidden', 'true');
    const fallback = document.createElement('span');
    const nameParts = String(name || '').trim().split(/\s+/).filter(Boolean);
    fallback.textContent = nameParts.slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join('') || 'G';
    avatar.append(fallback);

    const imageUrl = trustedProfileImageUrl(imageValue);
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => image.remove(), { once: true });
      avatar.append(image);
    }
    return avatar;
  }

  function trustedTransactionImageUrl(value) {
    if (typeof value !== 'string' || value.length > 255) return '';
    try {
      const url = new URL(value, appRoot);
      const imagePrefix = new URL('assets/images/', appRoot).pathname;
      const imagePath = url.pathname.startsWith(imagePrefix)
        ? url.pathname.slice(imagePrefix.length)
        : '';
      return url.origin === window.location.origin &&
        !url.search &&
        !url.hash &&
        /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i.test(imagePath)
        ? url.href
        : '';
    } catch {
      return '';
    }
  }

  function transactionImageUrl(thread) {
    if (thread.type === 'reservation') {
      return trustedTransactionImageUrl(thread.transaction_image_url);
    }
    const imageKey = thread.transaction_image_key;
    if (typeof imageKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(imageKey)) return '';
    return trustedTransactionImageUrl(
      legacyMenuImages[imageKey] || `assets/images/menu/products/${imageKey}.jpg`
    );
  }

  function formatStayDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return String(value || '');
    return new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric' })
      .format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  }

  function createTransactionContext(thread) {
    const context = document.createElement('div');
    context.className = 'transaction-context';
    const media = document.createElement('div');
    media.className = 'transaction-context__media is-placeholder';
    const placeholder = document.createElement('span');
    placeholder.className = 'transaction-context__placeholder';
    placeholder.textContent = thread.type === 'reservation' ? 'ROOM' : 'FOOD';
    media.append(placeholder);

    const imageUrl = transactionImageUrl(thread);
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'transaction-context__image';
      image.src = imageUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.addEventListener('load', () => media.classList.remove('is-placeholder'), { once: true });
      image.addEventListener('error', () => image.remove(), { once: true });
      media.append(image);
    }

    const copy = document.createElement('div');
    copy.className = 'transaction-context__copy';
    const label = document.createElement('span');
    label.className = 'transaction-context__label';
    label.textContent = `${thread.type === 'reservation' ? 'Room booking' : 'Food order'} · ${thread.reference}`;
    const title = document.createElement('strong');
    title.className = 'transaction-context__title';
    title.textContent = thread.type === 'reservation'
      ? thread.title
      : thread.transaction_item_name || 'Order items';
    const details = document.createElement('small');
    details.className = 'transaction-context__details';
    details.textContent = thread.type === 'reservation'
      ? `${formatStayDate(thread.check_in)} – ${formatStayDate(thread.check_out)}${thread.unit_code_snapshot ? ` · ${thread.unit_code_snapshot}` : ''}`
      : `${thread.transaction_item_count || 0} item(s) · ${thread.status.replaceAll('_', ' ')}`;
    copy.append(label, title, details);
    context.append(media, copy);
    return context;
  }

  function renderThreads() {
    threadList.replaceChildren();
    if (threads.length === 0) {
      threadState.textContent = role === 'guest'
        ? 'No bookings or food orders are linked to your account yet.'
        : 'No guest transaction messages have arrived yet.';
      return;
    }

    const query = search?.value.trim().toLocaleLowerCase() || '';
    const visibleThreads = threads.filter((thread) =>
      `${threadLabel(thread)} ${thread.customer_name} ${thread.latest_message || ''}`.toLocaleLowerCase().includes(query)
    );
    threadState.textContent = visibleThreads.length === 0
      ? 'No transactions match your search.'
      : role === 'guest'
        ? 'Select a booking or order to start or continue a conversation.'
        : `${visibleThreads.length} transaction conversation(s)`;
    visibleThreads.forEach((thread) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `message-contact${selected?.type === thread.type && selected?.id === thread.id ? ' is-active' : ''}`;
      button.setAttribute('aria-pressed', String(selected?.type === thread.type && selected?.id === thread.id));
      const title = document.createElement('strong');
      title.textContent = role === 'admin'
        ? `${thread.customer_name.trim() || 'Guest'} · ${thread.reference}`
        : threadLabel(thread);
      const preview = document.createElement('small');
      preview.textContent = thread.latest_message || 'Start a conversation about this transaction.';
      const meta = document.createElement('span');
      meta.className = 'transaction-thread-meta';
      meta.textContent = thread.latest_message_at
        ? formatDate(thread.latest_message_at)
        : `${thread.status.replaceAll('_', ' ')} · ${formatDate(thread.transaction_created_at)}`;
      const copy = document.createElement('span');
      copy.className = 'contact-copy';
      copy.append(title, preview, meta);
      if (role === 'admin') {
        button.append(profileAvatar(
          thread.customer_profile_image_url,
          thread.customer_name,
          'transaction-avatar transaction-avatar--list'
        ));
      }
      button.append(copy);
      if (thread.unread_count > 0) {
        const badge = document.createElement('span');
        badge.className = 'message-unread-badge';
        badge.textContent = String(thread.unread_count);
        badge.setAttribute('aria-label', `${thread.unread_count} unread message(s)`);
        button.append(badge);
      }
      button.addEventListener('click', () => {
        selected = { type: thread.type, id: thread.id };
        if (role === 'admin') root.classList.add('has-selected-thread');
        status.textContent = '';
        refresh();
      });
      threadList.append(button);
    });
  }

  function renderMessages(thread, items) {
    header.replaceChildren();
    header.classList.add('has-transaction-context');
    const title = document.createElement('strong');
    title.textContent = threadLabel(thread);
    const detail = document.createElement('small');
    detail.textContent = `${thread.status.replaceAll('_', ' ')} · ${new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    }).format(thread.amount_pesos || 0)} · ${thread.customer_email}`;
    if (role === 'admin') {
      const backButton = document.createElement('button');
      backButton.type = 'button';
      backButton.className = 'admin-chat-back';
      backButton.textContent = '‹ All conversations';
      backButton.addEventListener('click', () => {
        root.classList.remove('has-selected-thread');
        threadList.querySelector('.message-contact[aria-pressed="true"]')?.focus();
      });
      const contact = document.createElement('div');
      contact.className = 'admin-chat-contact';
      const copy = document.createElement('div');
      copy.className = 'admin-chat-contact__copy';
      copy.append(title, detail);
      contact.append(
        profileAvatar(
          thread.customer_profile_image_url,
          thread.customer_name,
          'transaction-avatar transaction-avatar--header'
        ),
        copy
      );
      header.append(backButton, contact, createTransactionContext(thread));
    } else {
      const copy = document.createElement('div');
      copy.className = 'chat-heading';
      copy.append(title, detail);
      header.append(copy, createTransactionContext(thread));
    }

    messages.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'message-thread-empty';
      empty.textContent = role === 'guest'
        ? 'Send a message about this booking or order. The resort team will reply here.'
        : 'The guest has not sent any messages in this conversation yet.';
      messages.append(empty);
    }
    items.forEach((item) => {
      const outgoing = item.sender_role === role;
      const bubble = document.createElement('p');
      bubble.className = `chat-message${outgoing ? ' is-outgoing' : ''}`;
      bubble.textContent = item.message;
      const meta = document.createElement('span');
      meta.className = `chat-time${outgoing ? ' is-right' : ''}`;
      meta.textContent = `${item.sender_name || (outgoing ? 'You' : 'Guest')} · ${formatDate(item.created_at)}`;
      if (role === 'admin' && item.sender_role === 'guest') {
        const row = document.createElement('div');
        row.className = 'admin-chat-message-row';
        const content = document.createElement('div');
        content.className = 'admin-chat-message-content';
        content.append(bubble, meta);
        row.append(
          profileAvatar(
            item.sender_profile_image_url,
            item.sender_name,
            'transaction-avatar transaction-avatar--message'
          ),
          content
        );
        messages.append(row);
      } else {
        messages.append(bubble, meta);
      }
    });
    messages.scrollTop = messages.scrollHeight;
    input.disabled = false;
    submit.disabled = false;
  }

  function notifyNewIncomingMessages(thread, items) {
    const threadKey = `${thread.type}:${thread.id}`;
    const incoming = items.filter((item) => item.sender_role !== role);
    const latestIncomingId = incoming.reduce(
      (latestId, item) => Math.max(latestId, Number(item.id) || 0),
      0
    );
    const previousIncomingId = lastIncomingMessageIds.get(threadKey);
    lastIncomingMessageIds.set(threadKey, latestIncomingId);
    if (previousIncomingId === undefined || latestIncomingId <= previousIncomingId) return;

    const newMessages = incoming.filter((item) => Number(item.id) > previousIncomingId);
    const latestMessage = newMessages[newMessages.length - 1];
    if (!latestMessage) return;

    const preview = String(latestMessage.message).replace(/\s+/g, ' ').trim();
    const shortPreview = preview.length > 140 ? `${preview.slice(0, 137)}…` : preview;
    window.TrogonsToast?.show({
      type: 'info',
      title: role === 'admin' ? 'New guest message' : 'New message from the resort',
      message: `${newMessages.length > 1 ? `${newMessages.length} new messages · ` : ''}${shortPreview}`,
    });
  }

  function setEmptyThread() {
    if (role === 'admin') root.classList.remove('has-selected-thread');
    header.textContent = 'Select a booking or food order';
    header.classList.remove('has-transaction-context');
    messages.replaceChildren();
    const empty = document.createElement('p');
    empty.className = 'message-thread-empty';
    empty.textContent = role === 'guest'
      ? 'Your transaction conversations will appear here.'
      : 'Select a guest conversation to review and reply.';
    messages.append(empty);
    input.disabled = true;
    submit.disabled = true;
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const listResult = await request(endpoint);
      threads = listResult.threads;
      threadState.classList.remove('is-error');
      if (selected && !threads.some((thread) => thread.type === selected.type && thread.id === selected.id)) {
        selected = null;
      }

      if (!selected) {
        const params = new URLSearchParams(window.location.search);
        const initialType = params.get('type');
        const initialId = Number(params.get('id'));
        const initialReference = params.get('reference');
        const initialThread = threads.find((thread) =>
          (initialType && initialId && thread.type === initialType && thread.id === initialId) ||
          (initialReference && thread.reference === initialReference)
        );
        const firstThread = initialThread || threads.find((thread) => thread.unread_count > 0) || threads[0];
        if (firstThread) selected = { type: firstThread.type, id: firstThread.id };
      }
      renderThreads();
      if (!selected) {
        setEmptyThread();
        return;
      }

      await request(endpoint, {
        method: 'PATCH',
        headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
        body: JSON.stringify({ ...selected, action: 'mark_read' }),
      });
      const params = new URLSearchParams({ type: selected.type, id: String(selected.id) });
      const detail = await request(`${endpoint}?${params}`);
      const updatedList = await request(endpoint);
      threads = updatedList.threads;
      renderThreads();
      renderMessages(detail.thread, detail.messages);
      notifyNewIncomingMessages(detail.thread, detail.messages);
      window.dispatchEvent(new Event('transaction-messages-updated'));
    } catch (error) {
      threadList.replaceChildren();
      threadState.textContent = error.message;
      threadState.classList.add('is-error');
      setEmptyThread();
      console.error('[Transaction Messages]', error);
    } finally {
      loading = false;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!selected || !message) return;
    if (message.length > 2000) {
      status.textContent = 'Messages must contain 2,000 characters or fewer.';
      return;
    }
    submit.disabled = true;
    status.textContent = 'Sending…';
    try {
      const result = await request(endpoint, {
        method: 'POST',
        headers: { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' },
        body: JSON.stringify({ ...selected, message }),
      });
      input.value = '';
      status.textContent = result.message;
      await refresh();
    } catch (error) {
      status.textContent = error.message;
      console.error('[Transaction Message Send]', error);
    } finally {
      submit.disabled = false;
    }
  });

  search?.addEventListener('input', renderThreads);
  refresh();
  window.setInterval(() => {
    if (!document.hidden) refresh();
  }, 15000);
})();
