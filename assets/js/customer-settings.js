const changePasswordForm = document.getElementById('change-password-form');
const passwordChangeMessage = document.getElementById('password-change-message');
const preferencesForm = document.getElementById('communication-preferences-form');
const preferencesMessage = document.getElementById('preferences-message');

changePasswordForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!(form instanceof HTMLFormElement) || !form.reportValidity()) return;

  const button = form.querySelector('button[type="submit"]');
  const originalText = button.textContent;
  const currentPassword = form.elements.namedItem('current_password').value;
  const newPassword = form.elements.namedItem('new_password').value;
  const confirmPassword = form.elements.namedItem('confirm_password').value;

  if (newPassword.length < 8 || newPassword.length > 72) {
    showPasswordChangeMessage('New password must be between 8 and 72 characters.', true);
    return;
  }
  if (newPassword !== confirmPassword) {
    showPasswordChangeMessage('New passwords do not match.', true);
    return;
  }

  button.disabled = true;
  button.textContent = 'Please wait…';
  showPasswordChangeMessage('');
  const toastId = window.TrogonsToast.show({
    type: 'progress',
    title: 'Updating your password…',
    message: 'Your account security is being updated.',
  });
  try {
    const response = await fetch('../../../backend/api/auth/change-password.php', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
      },
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      }),
    });
    const result = await response.json();

    if (!response.ok || !result.success) {
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Password could not be updated',
        message: result.message || 'Please check your details and try again.',
      });
      showPasswordChangeMessage(result.message || 'The password could not be updated. Please try again.', true);
      return;
    }

    const emailField = form.querySelector('#settings-email');
    const email = emailField?.value || '';
    form.reset();
    if (emailField) emailField.value = email;
    showPasswordChangeMessage(result.message);
    window.TrogonsToast.update(toastId, {
      type: 'success',
      title: 'Password updated',
      message: result.message || 'Your password has been updated.',
    });
  } catch (error) {
    console.error('[Customer Settings] Password change failed:', error);
    showPasswordChangeMessage('Network error. Please check your connection and try again.', true);
    window.TrogonsToast.update(toastId, {
      type: 'error',
      title: 'Password could not be updated',
      message: 'Network error. Please check your connection and try again.',
    });
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
});

function showPasswordChangeMessage(message, isError = false) {
  if (!passwordChangeMessage) return;
  passwordChangeMessage.textContent = message;
  passwordChangeMessage.style.color = isError ? '#f87171' : '#4ade80';
  passwordChangeMessage.style.marginTop = '12px';
}

function showPreferencesMessage(message, isError = false) {
  if (!preferencesMessage) return;
  preferencesMessage.textContent = message;
  preferencesMessage.classList.toggle('is-error', isError);
}

async function loadPreferences() {
  try {
    const response = await fetch('../../../backend/api/customer/preferences.php', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Communication preferences could not be loaded.');
    }
    Object.entries(result.preferences).forEach(([name, value]) => {
      const input = preferencesForm.elements.namedItem(name);
      if (input instanceof HTMLInputElement) input.checked = value;
    });
    preferencesForm.querySelector('button[type="submit"]').disabled = false;
    showPreferencesMessage('');
  } catch (error) {
    showPreferencesMessage(error.message, true);
    console.error('[Customer Settings] Preferences could not be loaded:', error);
  }
}

preferencesForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = preferencesForm.querySelector('button[type="submit"]');
  const preferences = Object.fromEntries(
    Array.from(preferencesForm.querySelectorAll('input[type="checkbox"]'))
      .map((input) => [input.name, input.checked])
  );
  button.disabled = true;
  showPreferencesMessage('Saving preferences…');
  const toastId = window.TrogonsToast.show({
    type: 'progress',
    title: 'Saving your preferences…',
    message: 'Your communication settings are being updated.',
  });
  try {
    const response = await fetch('../../../backend/api/customer/preferences.php', {
      method: 'PUT',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
      },
      body: JSON.stringify(preferences),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.message || 'Communication preferences could not be saved.');
    }
    showPreferencesMessage(result.message);
    window.TrogonsToast.update(toastId, {
      type: 'success',
      title: 'Preferences saved',
      message: result.message || 'Your communication preferences have been saved.',
    });
  } catch (error) {
    showPreferencesMessage(error.message, true);
    window.TrogonsToast.update(toastId, {
      type: 'error',
      title: 'Preferences could not be saved',
      message: error.message,
    });
    console.error('[Customer Settings] Preferences could not be saved:', error);
  } finally {
    button.disabled = false;
  }
});

if (preferencesForm) loadPreferences();
