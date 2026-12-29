(() => {
  const form = document.getElementById('customer-profile-form');
  if (!form) return;

  const endpoint = '../../../backend/api/customer/profile.php';
  const imageEndpoint = '../../../backend/api/customer/profile-image.php';
  const status = document.getElementById('profile-status');
  const submit = form.querySelector('button[type="submit"]');
  const imageButton = document.getElementById('profile-image-button');
  const imageInput = document.getElementById('profile-image-input');
  const profileImage = document.getElementById('profile-image');
  const initials = document.getElementById('profile-initials');
  imageButton.disabled = true;
  const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  };

  function renderProfileImage(value, fallbackInitials = initials.textContent) {
    const imageUrl = window.resolveCustomerProfileImageUrl?.(value) || '';
    if (!imageUrl) {
      profileImage.hidden = true;
      profileImage.removeAttribute('src');
      initials.hidden = false;
      initials.textContent = fallbackInitials;
      return;
    }

    profileImage.onerror = () => {
      profileImage.hidden = true;
      initials.hidden = false;
    };
    profileImage.src = imageUrl;
    profileImage.hidden = false;
    initials.hidden = true;
  }

  async function loadProfile() {
    submit.disabled = true;
    try {
      const response = await fetch(endpoint, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your profile could not be loaded.');
      }

      const profile = result.profile;
      form.elements.namedItem('first_name').value = profile.first_name;
      form.elements.namedItem('last_name').value = profile.last_name;
      form.elements.namedItem('email').value = profile.email;
      form.elements.namedItem('phone').value = profile.phone || '';
      renderProfileImage(profile.profile_image_url, profile.initials);
      document.getElementById('profile-name').textContent = `${profile.first_name} ${profile.last_name}`;
      document.getElementById('profile-email').textContent = profile.email;
      document.getElementById('profile-member-since').textContent = `Guest since ${profile.member_since}`;
      setStatus('');
      submit.disabled = false;
      imageButton.disabled = false;
    } catch (error) {
      setStatus(error.message, true);
      console.error('[Customer Profile]', error);
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const data = Object.fromEntries(new FormData(form).entries());
    submit.disabled = true;
    setStatus('Saving profile…');
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Saving your profile…',
      message: 'Your profile is being updated. Please wait a moment.',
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
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your profile could not be saved.');
      }

      const profile = result.profile;
      initials.textContent = profile.initials;
      if (profileImage.hidden) initials.hidden = false;
      document.getElementById('profile-name').textContent = profile.name;
      document.getElementById('profile-email').textContent = profile.email;
      setStatus(result.message);
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: 'Profile updated',
        message: result.message || 'Your profile changes have been saved.',
      });
      window.dispatchEvent(new CustomEvent('customer-profile-updated', { detail: profile }));
    } catch (error) {
      setStatus(error.message, true);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Profile could not be saved',
        message: error.message,
      });
      console.error('[Customer Profile Save]', error);
    } finally {
      submit.disabled = false;
    }
  });

  imageButton.addEventListener('click', () => imageInput.click());
  imageInput.addEventListener('change', async () => {
    const file = imageInput.files?.[0];
    if (!file) return;

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (file.size < 1 || file.size > 5 * 1024 * 1024 ||
        (file.type && !allowedTypes.has(file.type))) {
      setStatus(file.size > 5 * 1024 * 1024
        ? 'The image must be no larger than 5 MB.'
        : 'Choose a JPG, PNG, or WebP image.', true);
      window.TrogonsToast.show({
        type: 'warning',
        title: 'Choose a supported photo',
        message: 'Use a JPG, PNG, or WebP image no larger than 5 MB.',
      });
      imageInput.value = '';
      return;
    }

    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Uploading your photo…',
      message: 'Your profile photo is being saved.',
    });
    imageInput.disabled = true;
    imageButton.disabled = true;
    try {
      const data = new FormData();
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
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your profile photo could not be saved.');
      }

      renderProfileImage(result.profile_image_url);
      setStatus(result.message || 'Your profile photo has been updated.');
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: 'Photo updated',
        message: result.message || 'Your profile photo has been updated.',
      });
      window.dispatchEvent(new CustomEvent('customer-profile-updated', {
        detail: { profile_image_url: result.profile_image_url },
      }));
    } catch (error) {
      setStatus(error.message, true);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Photo could not be updated',
        message: error.message,
      });
      console.error('[Customer Profile Photo]', error);
    } finally {
      imageInput.disabled = false;
      imageButton.disabled = false;
      imageInput.value = '';
    }
  });

  loadProfile();
})();
