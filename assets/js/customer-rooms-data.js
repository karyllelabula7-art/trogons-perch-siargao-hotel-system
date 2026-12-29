(() => {
  const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const endpoint = isLocalDevelopment
    ? 'http://localhost:8000/api/public/accommodations'
    : '../../../backend/api/public/accommodations.php';
  const favoritesEndpoint = '../../../backend/api/customer/favorites.php';
  const list = document.getElementById('customer-accommodations');
  const state = document.getElementById('rooms-data-state');
  let favoriteIds = new Set();
  let updatingFavorites = false;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    })[character]);
  }

  function safeImageUrl(value) {
    const image = String(value ?? '').trim();
    if (/^https:\/\//i.test(image)) return image;
    if (/^(?:\.\.\/|[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:jpe?g|png|webp|svg)$/i.test(image)) {
      return `../../../${image.replace(/^(?:\.\.\/)+/, '')}`;
    }
    return '';
  }

  async function loadAccommodations() {
    try {
      const [response, favoritesResponse] = await Promise.all([
        fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' }),
        fetch(favoritesEndpoint, { credentials: 'same-origin', cache: 'no-store' }),
      ]);
      const [data, favoritesData] = await Promise.all([response.json(), favoritesResponse.json()]);
      if (!response.ok || !data.success) throw new Error(data.message || 'Could not load accommodations.');
      if (!favoritesResponse.ok || !favoritesData.success) {
        throw new Error(favoritesData.message || 'Your saved accommodations could not be loaded.');
      }
      favoriteIds = new Set(favoritesData.favorites.map((item) => item.id));
      list.replaceChildren();

      if (!data.accommodations.length) {
        state.textContent = 'No published accommodations are available yet.';
        return;
      }

      state.textContent = '';
      data.accommodations.forEach((accommodation) => {
        const card = document.createElement('article');
        card.className = 'guest-room-card';
        const imageUrl = safeImageUrl(accommodation.cover_image);
        const imageMarkup = imageUrl
          ? `<div class="guest-room-image"><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(accommodation.name)}"></div>`
          : '';
        card.innerHTML = `
          ${imageMarkup}
          <div class="guest-room-body">
            <p class="guest-room-sub">${escapeHtml(accommodation.category)}</p>
            <div class="guest-room-title-row">
              <h2 class="guest-room-title">${escapeHtml(accommodation.name)}</h2>
              <button class="favorite-toggle" type="button" aria-pressed="${favoriteIds.has(accommodation.id)}"
                aria-label="${favoriteIds.has(accommodation.id) ? 'Remove' : 'Add'} ${escapeHtml(accommodation.name)} ${favoriteIds.has(accommodation.id) ? 'from' : 'to'} favorites">
                ${favoriteIds.has(accommodation.id) ? '♥' : '♡'}
              </button>
            </div>
            <p class="guest-room-sub">${escapeHtml(accommodation.description || 'Accommodation details coming soon.')}</p>
            <div class="room-amenities">${accommodation.max_guests} guest capacity</div>
            <div class="guest-room-bottom">
              <span class="guest-room-price">${accommodation.starting_rate_pesos === null
                ? 'Rate by date'
                : `${new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }).format(accommodation.starting_rate_pesos)}+`}
                <small>${accommodation.active_units} active unit(s) · price depends on stay dates</small>
              </span>
              <a class="customer-button is-primary" href="../../public/booking/step-1-dates.html">Check dates</a>
            </div>
          </div>
        `;
        card.querySelector('.favorite-toggle').addEventListener('click', () => toggleFavorite(accommodation));
        list.append(card);
      });
    } catch (error) {
      list.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Customer Accommodations]', error);
    }
  }

  async function toggleFavorite(accommodation, isUndo = false) {
    if (updatingFavorites) return;
    updatingFavorites = true;
    const saved = favoriteIds.has(accommodation.id);
    try {
      const response = await fetch(favoritesEndpoint, {
        method: saved ? 'DELETE' : 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
        },
        body: JSON.stringify({ accommodation_type_id: accommodation.id }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your favorites could not be updated.');
      }
      if (result.saved) favoriteIds.add(accommodation.id);
      else favoriteIds.delete(accommodation.id);
      state.textContent = result.message;
      state.classList.remove('is-error');
      await loadAccommodations();
      if (isUndo) {
        window.TrogonsToast.show({
          type: 'success',
          title: 'Favorite change undone',
          message: `${accommodation.name} was ${result.saved ? 'added to' : 'removed from'} your favorites.`,
        });
      } else {
        window.TrogonsToast.show({
          type: result.saved ? 'saved' : 'success',
          title: result.saved ? 'Added to your favorites' : 'Removed from your favorites',
          message: result.saved
            ? `${accommodation.name} is now in your favorites.`
            : `${accommodation.name} was removed from your favorites.`,
          action: {
            label: 'Undo',
            onClick: () => toggleFavorite(accommodation, true),
          },
        });
      }
    } catch (error) {
      state.textContent = error.message;
      state.classList.add('is-error');
      window.TrogonsToast.show({
        type: 'error',
        title: 'Favorites could not be updated',
        message: error.message,
      });
      console.error('[Customer Favorites]', error);
    } finally {
      updatingFavorites = false;
    }
  }

  const datetime = document.getElementById('rooms-datetime');
  if (datetime) {
    datetime.textContent = new Intl.DateTimeFormat('en-PH', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'Asia/Manila',
    }).format(new Date());
  }

  loadAccommodations();
})();
