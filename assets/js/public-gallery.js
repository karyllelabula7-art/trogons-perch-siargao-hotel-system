(() => {
  const endpoint = '../../../backend/api/public/gallery.php';
  const grid = document.getElementById('public-gallery');
  const filters = document.getElementById('gallery-filters');
  const state = document.getElementById('gallery-state');
  const lightbox = document.getElementById('lightbox');
  const lightboxImage = document.getElementById('lightbox-image');
  const lightboxCaption = document.getElementById('lightbox-caption');
  let items = [];
  let selectedCategory = '';

  function imageUrl(path) {
    return /^assets\/images\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/i.test(String(path))
      ? `../../../${path}`
      : '';
  }

  async function load() {
    try {
      const response = await fetch(endpoint, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Gallery could not be loaded.');
      items = result.media;
      renderFilters();
      renderItems();
      state.classList.add('public-gallery-state');
      state.textContent = items.length
        ? ''
        : 'No gallery images have been published yet.';
    } catch (error) {
      grid.replaceChildren();
      filters.replaceChildren();
      state.textContent = error.message;
      state.classList.add('public-gallery-state');
      state.classList.add('is-error');
      console.error('[Public Gallery]', error);
    }
  }

  function renderFilters() {
    const categories = [...new Set(items.map((item) => item.category))];
    filters.replaceChildren();
    [['', 'All images'], ...categories.map((category) => [category, category])].forEach(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `filter-pill${selectedCategory === value ? ' is-active' : ''}`;
      button.textContent = label;
      button.setAttribute('aria-pressed', String(selectedCategory === value));
      button.addEventListener('click', () => {
        selectedCategory = value;
        renderFilters();
        renderItems();
      });
      filters.append(button);
    });
  }

  function renderItems() {
    grid.replaceChildren();
    items.filter((item) => !selectedCategory || item.category === selectedCategory).forEach((item) => {
      const url = imageUrl(item.image_path);
      if (!url) return;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gallery-card';
      card.setAttribute('aria-label', `View ${item.title}`);
      const title = document.createElement('span');
      title.className = 'gallery-tag';
      title.textContent = item.category;
      const image = document.createElement('img');
      image.src = url;
      image.alt = item.alt_text;
      image.loading = 'lazy';
      const caption = document.createElement('span');
      caption.className = 'gallery-card__caption';
      caption.textContent = item.title;
      card.append(title, image, caption);
      card.addEventListener('click', () => {
        lightboxImage.src = url;
        lightboxImage.alt = item.alt_text;
        lightboxCaption.textContent = item.title;
        lightbox.hidden = false;
      });
      grid.append(card);
    });
  }

  document.getElementById('lightbox-close').addEventListener('click', () => { lightbox.hidden = true; });
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) lightbox.hidden = true;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') lightbox.hidden = true;
  });

  load();
})();
