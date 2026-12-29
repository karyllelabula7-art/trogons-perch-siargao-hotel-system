(() => {
  const endpoint = '../../../backend/api/public/experiences.php';
  const grid = document.getElementById('experience-cards');
  const filters = document.getElementById('experience-filters');
  const state = document.getElementById('experiences-state');
  const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
  let experiences = [];
  let selectedCategory = '';

  function safeImageUrl(value) {
    const file = String(value ?? '');
    return /^assets\/images\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp)$/i.test(file)
      ? `../../../${file}`
      : '';
  }

  async function load() {
    try {
      const response = await fetch(endpoint, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Experiences could not be loaded.');
      experiences = result.experiences;
      renderFilters();
      renderCards();
      if (experiences.length) {
        state.textContent = '';
        state.hidden = true;
      } else {
        state.textContent = 'There are no experiences listed right now. Please contact our team for current options.';
        state.hidden = false;
      }
    } catch (error) {
      grid.replaceChildren();
      filters.replaceChildren();
      state.textContent = error.message;
      state.hidden = false;
      state.classList.add('is-error');
      console.error('[Public Experiences]', error);
    }
  }

  function renderFilters() {
    const categories = [...new Set(experiences.map((item) => item.category))];
    filters.replaceChildren();
    [['', 'All experiences'], ...categories.map((category) => [category, category])].forEach(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `filter-pill${selectedCategory === value ? ' is-active' : ''}`;
      button.textContent = label;
      button.setAttribute('aria-pressed', String(selectedCategory === value));
      button.addEventListener('click', () => {
        selectedCategory = value;
        renderFilters();
        renderCards();
      });
      filters.append(button);
    });
  }

  function renderCards() {
    grid.replaceChildren();
    experiences
      .filter((item) => !selectedCategory || item.category === selectedCategory)
      .forEach((item) => {
        const card = document.createElement('article');
        card.className = 'exp-card-v2';
        const image = document.createElement('div');
        image.className = 'exp-card-v2__img';
        const imageUrl = safeImageUrl(item.image_path);
        if (imageUrl) {
          const img = document.createElement('img');
          img.src = imageUrl;
          img.alt = item.name;
          img.loading = 'lazy';
          image.append(img);
        }
        const body = document.createElement('div');
        body.className = 'exp-card-v2__body';
        const meta = document.createElement('div');
        meta.className = 'exp-card-v2__meta';
        const durationText = String(item.duration ?? '').trim();
        if (durationText && !/^confirm with resort$/i.test(durationText)) {
          const duration = document.createElement('span');
          duration.textContent = durationText;
          meta.append(duration);
        }
        const category = document.createElement('span');
        category.textContent = item.category;
        meta.append(category);
        const title = document.createElement('h2');
        title.className = 'exp-card-v2__title';
        title.textContent = item.name;
        const description = document.createElement('p');
        description.className = 'exp-card-v2__desc';
        description.textContent = item.description;
        const footer = document.createElement('div');
        footer.className = 'exp-card-v2__footer';
        const price = document.createElement('div');
        price.className = 'exp-card-v2__price';
        const priceAmount = document.createElement('span');
        priceAmount.className = 'exp-card-v2__price-num';
        priceAmount.textContent = item.price_pesos ? money.format(item.price_pesos) : 'Ask for price';
        const priceLabel = document.createElement('span');
        priceLabel.className = 'exp-card-v2__price-label';
        priceLabel.textContent = item.price_pesos ? 'PER PERSON · CONFIRM WITH RESORT' : 'PRICING ON REQUEST';
        price.append(priceAmount, priceLabel);
        const ask = document.createElement('a');
        ask.className = 'btn btn-primary btn-sm';
        ask.href = `../contact/contact.html?experience=${encodeURIComponent(item.name)}`;
        ask.textContent = 'Send an inquiry';
        footer.append(price, ask);
        body.append(meta, title, description, footer);
        card.append(image, body);
        grid.append(card);
      });
  }

  load();
})();
