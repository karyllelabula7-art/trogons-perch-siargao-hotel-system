(() => {
  if (window.TrogonsLogoutConfirmation) return;

  const styles = document.createElement('style');
  styles.textContent = `
    .tp-logout-dialog {
      position: fixed;
      inset: 0;
      height: fit-content;
      width: min(380px, calc(100vw - 32px));
      max-width: calc(100vw - 32px);
      max-height: calc(100dvh - 24px);
      padding: 0;
      overflow-y: auto;
      margin: auto;
      border: 1px solid rgba(31, 61, 46, .14);
      border-radius: 16px;
      color: #1a2a20;
      background: #fff;
      box-shadow: 0 24px 80px rgba(20, 40, 30, .28);
      font-family: var(--font-sans, system-ui, sans-serif);
    }
    .tp-logout-dialog::backdrop {
      background: rgba(20, 40, 30, .62);
      backdrop-filter: blur(3px);
    }
    .tp-logout-dialog__content { padding: 22px; }
    .tp-logout-dialog__icon {
      display: grid;
      width: 40px;
      height: 40px;
      place-items: center;
      margin-bottom: 14px;
      border-radius: 12px;
      color: #b8733a;
      background: #fdf6ee;
      box-shadow: inset 0 0 0 1px rgba(184, 115, 58, .12);
    }
    .tp-logout-dialog__icon svg { width: 21px; height: 21px; }
    .tp-logout-dialog__title {
      margin: 0;
      color: #1b3023;
      font-family: var(--font-serif, Georgia, serif);
      font-size: 1.4rem;
      line-height: 1.25;
      font-weight: 500;
    }
    .tp-logout-dialog__message {
      margin: 8px 0 18px;
      color: #697669;
      font-size: .88rem;
      line-height: 1.55;
    }
    .tp-logout-dialog__actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .tp-logout-dialog__button {
      display: inline-flex;
      min-width: 104px;
      min-height: 42px;
      align-items: center;
      justify-content: center;
      padding: 0 14px;
      border: 1px solid transparent;
      border-radius: 8px;
      font: inherit;
      font-size: .85rem;
      font-weight: 700;
      cursor: pointer;
      transition: background-color 150ms ease, border-color 150ms ease, transform 150ms ease;
    }
    .tp-logout-dialog__button:hover { transform: translateY(-1px); }
    .tp-logout-dialog__button:focus-visible {
      outline: 3px solid #d5b66e;
      outline-offset: 3px;
    }
    .tp-logout-dialog__button--cancel {
      border-color: #d1cac0;
      color: #3c4e42;
      background: #fff;
    }
    .tp-logout-dialog__button--cancel:hover {
      border-color: #b7c8bc;
      background: #eef4f0;
    }
    .tp-logout-dialog__button--confirm {
      color: #fff;
      background: #1f3d2e;
    }
    .tp-logout-dialog__button--confirm:hover { background: #14281e; }
    @media (max-width: 420px) {
      .tp-logout-dialog__content { padding: 18px; }
      .tp-logout-dialog__actions { flex-direction: column-reverse; }
      .tp-logout-dialog__button { width: 100%; }
    }
    @media (prefers-reduced-motion: reduce) {
      .tp-logout-dialog__button { transition: none; }
      .tp-logout-dialog__button:hover { transform: none; }
    }
  `;
  document.head.append(styles);

  const dialog = document.createElement('dialog');
  dialog.className = 'tp-logout-dialog';
  dialog.setAttribute('aria-labelledby', 'tp-logout-dialog-title');
  dialog.setAttribute('aria-describedby', 'tp-logout-dialog-message');
  dialog.innerHTML = `
    <div class="tp-logout-dialog__content">
      <div class="tp-logout-dialog__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M10 17l5-5-5-5"></path>
          <path d="M15 12H3"></path>
          <path d="M12 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"></path>
        </svg>
      </div>
      <h2 class="tp-logout-dialog__title" id="tp-logout-dialog-title">Log out?</h2>
      <p class="tp-logout-dialog__message" id="tp-logout-dialog-message">Are you sure you want to log out of your account?</p>
      <div class="tp-logout-dialog__actions">
        <button class="tp-logout-dialog__button tp-logout-dialog__button--cancel" type="button" data-logout-cancel>Cancel</button>
        <button class="tp-logout-dialog__button tp-logout-dialog__button--confirm" type="button" data-logout-confirm>Log out</button>
      </div>
    </div>
  `;
  document.body.append(dialog);

  let resolveDecision = null;
  let returnFocus = null;

  function finish(confirmed) {
    if (!resolveDecision) return;
    const resolve = resolveDecision;
    resolveDecision = null;
    dialog.close();
    resolve(confirmed);
    if (returnFocus instanceof HTMLElement && returnFocus.isConnected) {
      returnFocus.focus({ preventScroll: true });
    }
  }

  dialog.querySelector('[data-logout-cancel]').addEventListener('click', () => finish(false));
  dialog.querySelector('[data-logout-confirm]').addEventListener('click', () => finish(true));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish(false);
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) finish(false);
  });

  window.TrogonsLogoutConfirmation = {
    ask() {
      if (dialog.open) return Promise.resolve(false);
      returnFocus = document.activeElement;
      return new Promise((resolve) => {
        resolveDecision = resolve;
        dialog.showModal();
        dialog.querySelector('[data-logout-cancel]').focus({ preventScroll: true });
      });
    },
  };
})();
