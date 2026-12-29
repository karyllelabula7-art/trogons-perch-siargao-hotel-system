(() => {
  const endpoint = '../../../backend/api/admin/profile.php';
  const imageEndpoint = '../../../backend/api/admin/profile-image.php';
  const formFields = {
    first_name: document.getElementById('first-name'),
    last_name: document.getElementById('last-name'),
    email: document.getElementById('email'),
    phone: document.getElementById('phone'),
  };
  const status = document.getElementById('profile-state');
  const personalForm = document.getElementById('personal-info-form');
  const securityForm = document.getElementById('security-form');
  const saveButton = document.getElementById('save-personal');
  const savePasswordButton = document.getElementById('save-security');
  const avatarButton = document.getElementById('profile-avatar-edit');
  const avatarInput = document.getElementById('profile-avatar-input');
  const coverButton = document.getElementById('profile-cover-edit');
  const coverInput = document.getElementById('profile-cover-input');
  const imageStatus = document.getElementById('profile-image-state');
  [avatarButton, coverButton].forEach((button) => {
    if (button) button.disabled = true;
  });
  let savedProfile = null;
  const activityTitles = {
    'menu_order.status_changed': 'Food order status updated',
    'menu_order.cash_collected': 'Food order payment recorded',
    'menu_order.refund_recorded': 'Food order refund recorded',
    'menu_order.refund_status_changed': 'Food order refund updated',
    'reservation.status_changed': 'Reservation status updated',
    'reservation.payment_collected': 'Reservation payment recorded',
    'reservation.refund_recorded': 'Reservation refund recorded',
    'reservation.refund_status_changed': 'Reservation refund updated',
    'contact_inquiry.status_changed': 'Contact inquiry updated',
    'transaction_message.replied': 'Guest message answered',
    'menu_catalog_item.status_changed': 'Menu item visibility updated',
    'system_settings.updated': 'System settings updated',
  };
  const entityNames = {
    reservation: 'reservation',
    menu_order: 'food order',
    contact_inquiry: 'contact inquiry',
    accommodation_type: 'accommodation type',
    accommodation_unit: 'accommodation unit',
    nightly_rate: 'nightly rate',
    menu_catalog_item: 'menu item',
    experience_offering: 'experience',
    gallery_media: 'gallery image',
    guest_account: 'guest account',
    admin_profile: 'admin profile',
    system_settings: 'system settings',
    availability_block: 'availability block',
  };
  const genericActivityVerbs = {
    create: 'Created',
    update: 'Updated',
    delete: 'Deleted',
    archive: 'Archived',
    deactivate: 'Deactivated',
    reactivate: 'Reactivated',
    change_password: 'Changed password for',
  };
  const activityDate = new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  function showState(message, isError = false, target = status) {
    if (!target) return;
    target.textContent = message;
    target.classList.toggle('is-error', isError);
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.method === 'PUT' ? { 'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '' } : {}),
        ...options.headers,
      },
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'The request could not be completed.');
    return result;
  }

  function activityTitle(item) {
    if (activityTitles[item.action]) return activityTitles[item.action];
    const entity = entityNames[item.entity_type] || 'record';
    const verb = genericActivityVerbs[item.action];
    if (verb) return `${verb} ${entity}`;
    return `${String(item.action || 'Updated').replace(/[._]+/g, ' ')} ${entity}`;
  }

  function formatActivityStatus(value) {
    return String(value).replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  function activityContext(item) {
    const entity = item.entity_display ||
      `${entityNames[item.entity_type] || 'Record'} #${item.entity_id}`;
    const context = [entity];
    if (item.from_status && item.to_status) {
      context.push(`${formatActivityStatus(item.from_status)} → ${formatActivityStatus(item.to_status)}`);
    } else if (item.amount_pesos !== null && item.amount_pesos !== undefined) {
      context.push(new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        maximumFractionDigits: 0,
      }).format(Number(item.amount_pesos)));
    }
    return context.join(' · ');
  }

  function renderActivity(items) {
    const list = document.getElementById('profile-activity-list');
    if (!list) return;
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('li');
      empty.className = 'activity-item';
      empty.textContent = 'No admin activity has been recorded yet.';
      list.append(empty);
      return;
    }
    items.forEach((item) => {
      const row = document.createElement('li');
      row.className = 'activity-item';
      const text = document.createElement('span');
      text.className = 'activity-text';
      const action = document.createElement('strong');
      action.textContent = activityTitle(item);
      const context = document.createElement('span');
      context.className = 'activity-context';
      context.textContent = activityContext(item);
      const time = document.createElement('time');
      time.dateTime = item.created_at;
      time.textContent = activityDate.format(new Date(item.created_at));
      text.append(action, context, time);
      row.append(text);
      list.append(row);
    });
  }

  function renderProfile(profile) {
    savedProfile = profile;
    renderProfileImages(profile);
    formFields.first_name.value = profile.first_name;
    formFields.last_name.value = profile.last_name;
    formFields.email.value = profile.email;
    formFields.phone.value = profile.phone;
    document.getElementById('display-name').textContent = profile.name;
    document.querySelectorAll('.profile-role-badge').forEach((el) => { el.textContent = 'Admin'; });
    document.getElementById('profile-member-since').textContent = `Admin since ${profile.member_since}`;
    document.getElementById('profile-bookings-count').textContent = profile.reservation_count;
    document.getElementById('profile-guests-count').textContent = profile.guest_count;
    document.getElementById('profile-status-value').textContent = profile.account_status;
    document.querySelectorAll('.heading-user, #admin-heading-user')
      .forEach((element) => { element.textContent = profile.name; });
    renderActivity(profile.activities);
  }

  function trustedProfileImageUrl(value) {
    if (typeof value !== 'string' || !value.startsWith('uploads/profile/')) return '';
    try {
      const appRoot = new URL('../../../', window.location.href);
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
    } catch (error) {
      console.error('[Admin Profile Image] The saved image URL is invalid.', error);
      return '';
    }
  }

  function renderProfileImages(profile) {
    const avatar = document.getElementById('profile-avatar');
    const cover = document.getElementById('profile-cover-bg');
    const avatarUrl = trustedProfileImageUrl(profile.profile_image_url);
    const coverUrl = trustedProfileImageUrl(profile.profile_cover_image_url);
    avatar.src = avatarUrl || '../../../assets/images/logo.svg';
    avatar.alt = avatarUrl ? `${profile.name} profile photo` : "Trogon's Perch logo";
    avatar.classList.toggle('has-custom-image', Boolean(avatarUrl));
    if (coverUrl) {
      cover.style.backgroundImage =
        `linear-gradient(115deg, rgba(20, 54, 38, 0.48), rgba(20, 54, 38, 0.12)), url("${coverUrl}")`;
    } else {
      cover.style.removeProperty('background-image');
    }
  }

  function setImageStatus(message, isError = false) {
    imageStatus.textContent = message;
    imageStatus.classList.toggle('is-error', isError);
  }

  async function uploadProfileImage(type, input) {
    const file = input.files?.[0];
    if (!file) return;
    const button = type === 'avatar' ? avatarButton : coverButton;
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (file.size < 1 || file.size > 5 * 1024 * 1024 ||
        (file.type && !allowedTypes.has(file.type))) {
      const message = file.size > 5 * 1024 * 1024
        ? 'The image must be no larger than 5 MB.'
        : 'Choose a JPG, PNG, or WebP image.';
      setImageStatus(message, true);
      window.TrogonsToast.show({
        type: 'warning',
        title: 'Choose a supported image',
        message,
      });
      input.value = '';
      return;
    }

    [avatarButton, coverButton, avatarInput, coverInput].forEach((control) => {
      control.disabled = true;
    });
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: type === 'avatar' ? 'Updating profile photo…' : 'Updating profile background…',
      message: 'Your image is being saved.',
    });
    try {
      const data = new FormData();
      data.append('image_type', type);
      data.append('profile_image', file);
      const response = await fetch(imageEndpoint, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
        },
        body: data,
      });
      const result = await response.json();
      if (!response.ok || !result.success || result.image_type !== type ||
          typeof result.image_url !== 'string') {
        throw new Error(result.message || 'The profile image could not be saved.');
      }

      const field = type === 'avatar' ? 'profile_image_url' : 'profile_cover_image_url';
      savedProfile = { ...savedProfile, [field]: result.image_url };
      renderProfileImages(savedProfile);
      setImageStatus(result.message || 'Profile image updated.');
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: type === 'avatar' ? 'Profile photo updated' : 'Profile background updated',
        message: result.message,
      });
    } catch (error) {
      setImageStatus(error.message, true);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Profile image could not be saved',
        message: error.message,
      });
      console.error('[Admin Profile Image]', error);
    } finally {
      [avatarButton, coverButton, avatarInput, coverInput].forEach((control) => {
        control.disabled = false;
      });
      input.value = '';
    }
  }

  avatarButton?.addEventListener('click', () => avatarInput.click());
  coverButton?.addEventListener('click', () => coverInput.click());
  avatarInput?.addEventListener('change', () => uploadProfileImage('avatar', avatarInput));
  coverInput?.addEventListener('change', () => uploadProfileImage('cover', coverInput));

  async function loadProfile() {
    try {
      const result = await request(endpoint);
      renderProfile(result.profile);
      [avatarButton, coverButton, avatarInput, coverInput].forEach((control) => {
        control.disabled = false;
      });
      showState('Profile details are loaded from your admin account.');
      return true;
    } catch (error) {
      showState(error.message, true);
      console.error('[Admin Profile]', error);
      return false;
    }
  }

  personalForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Saving your profile…',
      message: 'Your admin profile is being updated.',
    });
    try {
      const result = await request(endpoint, {
        method: 'PUT',
        body: JSON.stringify({
          action: 'profile',
          first_name: formFields.first_name.value.trim(),
          last_name: formFields.last_name.value.trim(),
          email: formFields.email.value.trim(),
          phone: formFields.phone.value.trim(),
        }),
      });
      if (await loadProfile()) {
        showState(result.message);
        window.TrogonsToast.update(toastId, {
          type: 'success',
          title: 'Profile updated',
          message: result.message || 'Your admin profile has been saved.',
        });
      } else {
        window.TrogonsToast.update(toastId, {
          type: 'warning',
          title: 'Profile saved; refresh needed',
          message: 'Your changes were saved, but the latest profile details could not be reloaded.',
        });
      }
    } catch (error) {
      showState(error.message, true);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Profile could not be saved',
        message: error.message,
      });
      console.error('[Admin Profile]', error);
    } finally {
      saveButton.disabled = false;
    }
  });

  document.getElementById('discard-personal')?.addEventListener('click', () => {
    if (savedProfile) renderProfile(savedProfile);
    showState('');
  });

  securityForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;
    const securityStatus = document.getElementById('security-state');
    if (newPassword !== confirmPassword) {
      showState('New passwords do not match.', true, securityStatus);
      window.TrogonsToast.show({
        type: 'error',
        title: 'Password could not be updated',
        message: 'New passwords do not match.',
      });
      return;
    }
    savePasswordButton.disabled = true;
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Updating your password…',
      message: 'Your account security is being updated.',
    });
    try {
      const result = await request(endpoint, {
        method: 'PUT',
        body: JSON.stringify({ action: 'password', current_password: currentPassword, new_password: newPassword }),
      });
      showState(result.message, false, securityStatus);
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: 'Password updated',
        message: result.message || 'Your password has been updated.',
      });
      document.getElementById('current-password').value = '';
      document.getElementById('new-password').value = '';
      document.getElementById('confirm-password').value = '';
      document.getElementById('password-strength-wrap').style.display = 'none';
    } catch (error) {
      showState(error.message, true, securityStatus);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Password could not be updated',
        message: error.message,
      });
      console.error('[Admin Profile]', error);
    } finally {
      savePasswordButton.disabled = false;
    }
  });

  document.getElementById('new-password')?.addEventListener('input', (event) => {
    const value = event.target.value;
    const wrap = document.getElementById('password-strength-wrap');
    const track = document.getElementById('password-strength-track');
    const bar = document.getElementById('password-strength-bar');
    const label = document.getElementById('password-strength-label');
    if (!value) {
      wrap.style.display = 'none';
      return;
    }
    const score = [
      value.length >= 12,
      /[A-Z]/.test(value),
      /[0-9]/.test(value),
      /[^A-Za-z0-9]/.test(value),
    ].filter(Boolean).length;
    const labels = ['Weak', 'Fair', 'Good', 'Strong'];
    const colors = ['#c94840', '#b8733a', '#c8a96e', '#2e8a5c'];
    wrap.style.display = 'flex';
    bar.style.width = `${score * 25}%`;
    bar.style.background = colors[Math.max(score - 1, 0)];
    label.textContent = labels[Math.max(score - 1, 0)];
    label.style.color = colors[Math.max(score - 1, 0)];
    track.setAttribute('aria-valuenow', String(score));
    track.setAttribute('aria-valuetext', labels[Math.max(score - 1, 0)]);
  });

  document.querySelectorAll('.password-toggle').forEach((button) => {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.target);
      if (!input) return;
      const isVisible = input.type === 'password';
      input.type = isVisible ? 'text' : 'password';
      button.textContent = isVisible ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(isVisible));
      button.setAttribute('aria-label', `${isVisible ? 'Hide' : 'Show'} ${input.id.replaceAll('-', ' ')}`);
    });
  });

  loadProfile();
})();
