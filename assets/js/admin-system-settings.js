(() => {
  const endpoint = '../../../backend/api/admin/system-settings.php';
  const form = document.getElementById('system-settings-form');
  const state = document.getElementById('settings-state');
  const save = document.getElementById('system-settings-save');

  const setState = (message, isError = false) => {
    state.textContent = message;
    state.classList.toggle('is-error', isError);
  };

  function applySettings(settings) {
    form.elements.resort_email.value = settings.resort_email;
    form.elements.resort_phone.value = settings.resort_phone;
    form.elements.resort_address.value = settings.resort_address;
    form.elements.booking_hold_minutes.value = String(settings.booking_hold_minutes);
    form.elements.food_vat_percent.value = String(settings.food_vat_percent);
    form.elements.food_service_percent.value = String(settings.food_service_percent);
    [
      'gcash_enabled',
      'card_enabled',
      'notify_reservations',
      'notify_food_orders',
      'notify_guest_messages',
      'notify_contact_inquiries',
    ].forEach((name) => {
      form.elements[name].checked = Boolean(settings[name]);
    });
  }

  async function load() {
    form.setAttribute('aria-busy', 'true');
    save.disabled = true;
    setState('Loading saved settings…');
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'System settings could not be loaded.');
      }
      applySettings(result.settings);
      setState('Settings loaded. Changes affect new transactions unless noted.');
      save.disabled = false;
    } catch (error) {
      setState(error.message, true);
      console.error('[Admin System Settings]', error);
    } finally {
      form.setAttribute('aria-busy', 'false');
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    const body = {
      resort_email: String(data.get('resort_email') || '').trim(),
      resort_phone: String(data.get('resort_phone') || '').trim(),
      resort_address: String(data.get('resort_address') || '').trim(),
      booking_hold_minutes: Number(data.get('booking_hold_minutes')),
      food_vat_percent: Number(data.get('food_vat_percent')),
      food_service_percent: Number(data.get('food_service_percent')),
      gcash_enabled: form.elements.gcash_enabled.checked,
      card_enabled: form.elements.card_enabled.checked,
      notify_reservations: form.elements.notify_reservations.checked,
      notify_food_orders: form.elements.notify_food_orders.checked,
      notify_guest_messages: form.elements.notify_guest_messages.checked,
      notify_contact_inquiries: form.elements.notify_contact_inquiries.checked,
    };

    form.setAttribute('aria-busy', 'true');
    save.disabled = true;
    save.textContent = 'Saving…';
    setState('Saving settings…');
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Saving your changes…',
      message: 'System settings are being updated. Please wait a moment.',
    });
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
        },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'System settings could not be saved.');
      }
      applySettings(result.settings);
      setState('Settings saved successfully.');
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: 'Settings saved',
        message: result.message || 'Your system settings have been updated.',
      });
    } catch (error) {
      setState(error.message, true);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Settings could not be saved',
        message: error.message,
      });
      console.error('[Admin System Settings]', error);
    } finally {
      form.setAttribute('aria-busy', 'false');
      save.disabled = false;
      save.textContent = 'Save settings';
    }
  });

  load();
})();
