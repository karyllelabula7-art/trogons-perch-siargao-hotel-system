(() => {
  const endpoint = '../../../backend/api/customer/favorites.php';
  const list = document.getElementById('customer-favorites');
  const state = document.getElementById('favorites-state');
  const money = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  });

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

  async function loadFavorites() {
    try {
      const response = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your saved accommodations could not be loaded.');
      }

      list.replaceChildren();
      if (!result.favorites.length) {
        state.textContent = 'You have not saved any accommodations yet. Use the heart on a room card to add one.';
        return;
      }
      result.favorites.forEach((accommodation) => list.append(renderFavorite(accommodation)));
      state.textContent = `${result.favorites.length} saved accommodation(s)`;
      state.classList.remove('is-error');
    } catch (error) {
      list.replaceChildren();
      state.textContent = error.message;
      state.classList.add('is-error');
      console.error('[Customer Favorites]', error);
    }
  }

  function renderFavorite(accommodation) {
    const card = document.createElement('article');
    card.className = 'favorite-card';
    const imageUrl = safeImageUrl(accommodation.cover_image);
    if (imageUrl) {
      const image = document.createElement('div');
      image.className = 'favorite-image';
      const img = document.createElement('img');
      img.src = imageUrl;
      img.alt = accommodation.name;
      img.loading = 'lazy';
      image.append(img);
      card.append(image);
    }

    const info = document.createElement('div');
    info.className = 'favorite-info';
    const category = document.createElement('small');
    category.textContent = accommodation.category;
    const title = document.createElement('h2');
    title.textContent = accommodation.name;
    const details = document.createElement('p');
    details.textContent = `${accommodation.max_guests} guest capacity`;
    const footer = document.createElement('div');
    footer.className = 'favorite-footer';
    const price = document.createElement('strong');
    price.className = 'favorite-price';
    price.textContent = accommodation.starting_rate_pesos === null
      ? 'Rate by date'
      : `${money.format(accommodation.starting_rate_pesos)}+`;
    const priceLabel = document.createElement('small');
    priceLabel.textContent = accommodation.starting_rate_pesos === null
      ? 'Select dates to check pricing'
      : 'Starting nightly rate';
    price.append(priceLabel);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'customer-button is-remove';
    remove.textContent = 'Remove';
    remove.addEventListener('click', () => removeFavorite(accommodation.id, remove));
    const book = document.createElement('a');
    book.className = 'customer-button is-primary';
    book.href = '../../public/booking/step-1-dates.html';
    book.textContent = 'Check dates';
    footer.append(price, remove, book);
    info.append(category, title, details, footer);
    card.append(info);
    return card;
  }

  async function removeFavorite(id, button) {
    button.disabled = true;
    try {
      const response = await fetch(endpoint, {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
        },
        body: JSON.stringify({ accommodation_type_id: id }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'The accommodation could not be removed.');
      }
      await loadFavorites();
    } catch (error) {
      state.textContent = error.message;
      state.classList.add('is-error');
      button.disabled = false;
      console.error('[Customer Favorite Remove]', error);
    }
  }

  loadFavorites();
})();
