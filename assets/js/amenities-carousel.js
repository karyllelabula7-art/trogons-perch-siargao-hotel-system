(() => {
  const wrapper = document.querySelector('.amenities-strip__wrapper');
  const track = wrapper?.querySelector('.amenities-strip__track');

  if (!wrapper || !track) {
    console.error('[Amenities carousel] Carousel markup is incomplete.');
    return;
  }

  const items = Array.from(track.children);
  if (!items.length) {
    console.error('[Amenities carousel] No amenity items were found.');
    return;
  }

  const originalSet = document.createElement('div');
  originalSet.className = 'amenities-strip__set';
  items.forEach((item, index) => {
    item.setAttribute('role', 'group');
    item.setAttribute('aria-roledescription', 'slide');
    item.setAttribute('aria-label', `${index + 1} of ${items.length}`);
    originalSet.append(item);
  });

  let resizeTimer = 0;

  function buildLoop() {
    track.classList.remove('is-looping');
    track.replaceChildren(originalSet);
    const cycleWidth = originalSet.getBoundingClientRect().width;
    if (cycleWidth <= 0) return;

    const copyCount = Math.max(2, Math.ceil(wrapper.clientWidth / cycleWidth) + 1);
    for (let index = 1; index < copyCount; index += 1) {
      const clone = originalSet.cloneNode(true);
      clone.classList.add('amenities-strip__set--clone');
      clone.setAttribute('aria-hidden', 'true');
      clone.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
      track.append(clone);
    }

    track.style.setProperty('--amenities-marquee-shift', `-${cycleWidth}px`);
    track.style.setProperty('--amenities-marquee-duration', `${Math.max(20, cycleWidth / 42)}s`);
    void track.offsetWidth;
    track.classList.add('is-looping');
  }

  function setVisibilityState() {
    track.style.animationPlayState = document.hidden ? 'paused' : '';
  }

  document.addEventListener('visibilitychange', setVisibilityState);
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(buildLoop, 120);
  }, { passive: true });

  buildLoop();
  setVisibilityState();
})();
