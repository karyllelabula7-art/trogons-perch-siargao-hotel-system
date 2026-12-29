(() => {
  const instances = new WeakMap();
  let openInstance = null;
  let optionId = 0;

  function close(instance, restoreFocus = false) {
    if (!instance || instance.options.hidden) return;
    instance.options.hidden = true;
    instance.trigger.setAttribute('aria-expanded', 'false');
    instance.trigger.removeAttribute('aria-activedescendant');
    instance.options.style.removeProperty('left');
    instance.options.style.removeProperty('top');
    instance.options.style.removeProperty('width');
    instance.options.style.removeProperty('max-height');
    if (openInstance === instance) openInstance = null;
    if (restoreFocus) instance.trigger.focus();
  }

  function closeOpenDropdown() {
    close(openInstance);
  }

  document.addEventListener('pointerdown', (event) => {
    if (openInstance && !openInstance.root.contains(event.target)) closeOpenDropdown();
  });
  window.addEventListener('resize', closeOpenDropdown);
  window.addEventListener('scroll', (event) => {
    if (openInstance && !openInstance.options.contains(event.target)) closeOpenDropdown();
  }, true);

  function initialize(root) {
    if (!(root instanceof HTMLElement) || instances.has(root)) return;
    const select = root.querySelector('select');
    if (!select) return;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = `admin-contained-select__trigger ${root.dataset.triggerClass || ''}`.trim();
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const current = document.createElement('span');
    current.className = 'admin-contained-select__current';
    trigger.append(current);

    const options = document.createElement('div');
    options.className = 'admin-contained-select__options';
    options.id = `admin-contained-options-${++optionId}`;
    options.setAttribute('role', 'listbox');
    options.setAttribute('aria-label', root.dataset.label || 'Options');
    options.hidden = true;
    trigger.setAttribute('aria-controls', options.id);
    root.append(trigger, options);

    const instance = {
      root,
      select,
      trigger,
      current,
      options,
      optionButtons: [],
    };
    instances.set(root, instance);

    function sync() {
      const selected = select.selectedOptions[0];
      current.textContent = selected ? selected.textContent.trim() : '';
      trigger.setAttribute(
        'aria-label',
        `${root.dataset.label || select.getAttribute('aria-label') || 'Choose an option'}: ${current.textContent}`
      );
      trigger.disabled = select.disabled;
      options.replaceChildren();
      instance.optionButtons = Array.from(select.options, (option) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'admin-contained-select__option';
        button.id = `admin-contained-option-${++optionId}`;
        button.setAttribute('role', 'option');
        button.setAttribute('aria-selected', String(option.selected));
        button.textContent = option.textContent.trim();
        button.disabled = option.disabled;
        button.dataset.value = option.value;
        button.addEventListener('click', () => {
          if (button.disabled) return;
          const changed = select.value !== option.value;
          select.value = option.value;
          if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
          close(instance, true);
        });
        options.append(button);
        return button;
      });
    }
    instance.sync = sync;

    function focusOption(index) {
      const available = instance.optionButtons.filter((button) => !button.disabled);
      if (!available.length) return;
      const clampedIndex = Math.max(0, Math.min(index, available.length - 1));
      const button = available[clampedIndex];
      button.focus({ preventScroll: true });
      instance.trigger.setAttribute('aria-activedescendant', button.id);
    }

    function open(edge = 'selected') {
      if (select.disabled || !instance.optionButtons.some((button) => !button.disabled)) return;
      closeOpenDropdown();
      instance.options.hidden = false;
      instance.trigger.setAttribute('aria-expanded', 'true');
      openInstance = instance;

      const rect = trigger.getBoundingClientRect();
      const viewportPadding = 8;
      const maxHeight = Math.min(320, Math.max(120, window.innerHeight - viewportPadding * 2));
      const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
      const spaceAbove = rect.top - viewportPadding;
      const openAbove = spaceBelow < Math.min(220, maxHeight) && spaceAbove > spaceBelow;
      const availableHeight = Math.max(80, Math.min(maxHeight, openAbove ? spaceAbove : spaceBelow));
      const width = Math.min(rect.width, window.innerWidth - viewportPadding * 2);
      const left = Math.max(viewportPadding, Math.min(rect.left, window.innerWidth - width - viewportPadding));
      const top = openAbove
        ? Math.max(viewportPadding, rect.top - availableHeight - viewportPadding)
        : Math.min(window.innerHeight - availableHeight - viewportPadding, rect.bottom + viewportPadding);
      instance.options.style.left = `${left}px`;
      instance.options.style.top = `${top}px`;
      instance.options.style.width = `${width}px`;
      instance.options.style.maxHeight = `${availableHeight}px`;

      const enabledOptions = instance.optionButtons.filter((button) => !button.disabled);
      const selectedIndex = enabledOptions.findIndex((button) => button.dataset.value === select.value);
      focusOption(edge === 'first'
        ? 0
        : edge === 'last'
          ? enabledOptions.length - 1
          : selectedIndex >= 0 ? selectedIndex : 0);
    }

    trigger.addEventListener('click', () => {
      if (instance.options.hidden) open();
      else close(instance, true);
    });
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open(event.key === 'ArrowDown' ? 'first' : 'selected');
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        open('last');
      }
    });
    options.addEventListener('keydown', (event) => {
      const enabledOptions = instance.optionButtons.filter((button) => !button.disabled);
      const currentIndex = enabledOptions.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex = currentIndex < 0
          ? 0
          : (currentIndex + step + enabledOptions.length) % enabledOptions.length;
        focusOption(nextIndex);
      } else if (event.key === 'Home') {
        event.preventDefault();
        focusOption(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        focusOption(enabledOptions.length - 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close(instance, true);
      } else if (event.key === 'Tab') {
        close(instance);
      }
    });
    root.addEventListener('focusout', (event) => {
      if (!root.contains(event.relatedTarget)) close(instance);
    });
    select.addEventListener('change', sync);

    select.classList.add('admin-contained-select__native');
    select.hidden = true;
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    sync();
  }

  function initializeAll(scope = document) {
    if (scope.matches?.('[data-admin-contained-select]')) initialize(scope);
    scope.querySelectorAll?.('[data-admin-contained-select]').forEach(initialize);
  }

  window.initializeAdminContainedSelect = initializeAll;
  window.refreshAdminContainedSelect = (selectOrRoot) => {
    const root = selectOrRoot instanceof HTMLSelectElement
      ? selectOrRoot.closest('[data-admin-contained-select]')
      : selectOrRoot;
    const instance = root && instances.get(root);
    if (!instance) return;
    if (openInstance === instance) close(instance);
    instance.sync();
  };

  initializeAll();
})();
