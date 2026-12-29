/**
 * ═══════════════════════════════════════════════════════════
 *  TROGON'S PERCH — jQuery Form Validation Suite
 *  Covers: Contact · Booking Modal Steps
 *  Authentication flows are handled by auth.js.
 *  Features: inline errors, toast notifications, success modal
 * ═══════════════════════════════════════════════════════════
 */
$(function () {

  /* ══════════════════════════════════════════════════════════
   * UTILITY: Inject shared CSS for validation UI
   * ══════════════════════════════════════════════════════════ */
  $('<style id="tp-validation-css">').text(`
    /* ── Field error state ── */
    .field-input.is-error {
      border-color: #d94040 !important;
      box-shadow: 0 0 0 3px rgba(217,64,64,0.12) !important;
      animation: shakeField 0.35s ease;
    }
    .field-input.is-success {
      border-color: #2e8a56 !important;
      box-shadow: 0 0 0 3px rgba(46,138,86,0.10) !important;
    }
    @keyframes shakeField {
      0%,100%{ transform:translateX(0); }
      20%     { transform:translateX(-6px); }
      40%     { transform:translateX(6px);  }
      60%     { transform:translateX(-4px); }
      80%     { transform:translateX(4px);  }
    }

    /* ── Inline error message ── */
    .field-error-msg {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 0.6875rem;
      font-weight: 600;
      color: #d94040;
      margin-top: 5px;
      opacity: 0;
      transform: translateY(-4px);
      transition: opacity 0.22s ease, transform 0.22s ease;
    }
    .field-error-msg.is-show {
      opacity: 1;
      transform: translateY(0);
    }
    .field-error-msg::before {
      content: '⚠';
      font-size: 0.75rem;
    }

    /* ── Toast notification ── */
    #tp-toast-wrap {
      position: fixed;
      bottom: 1.5rem;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99999;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.625rem;
      pointer-events: none;
    }
    #tp-toast-wrap .tp-toast {
      display: inline-flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.75rem 1.5rem;
      border-radius: 99px;
      font-family: var(--font-sans, system-ui);
      font-size: 0.8125rem;
      font-weight: 500;
      color: #fff;
      box-shadow: 0 8px 28px rgba(0,0,0,0.22);
      opacity: 0;
      transform: translateY(14px) scale(0.94);
      transition: opacity 0.28s ease, transform 0.28s ease;
      pointer-events: auto;
      white-space: nowrap;
    }
    #tp-toast-wrap .tp-toast.is-show  { opacity:1; transform:translateY(0) scale(1); }
    #tp-toast-wrap .tp-toast.is-hide  { opacity:0; transform:translateY(-8px) scale(0.94); }
    #tp-toast-wrap .tp-toast.tp-success { background: linear-gradient(135deg, #1f5c3a, #2e8a56); }
    #tp-toast-wrap .tp-toast.tp-error   { background: linear-gradient(135deg, #8b1e1e, #d94040); }
    #tp-toast-wrap .tp-toast.tp-info    { background: linear-gradient(135deg, #193d2d, #2a503c); }
    #tp-toast-wrap .tp-toast svg { width:16px; height:16px; flex-shrink:0; }

    /* ── Success modal ── */
    #tp-success-modal {
      position: fixed;
      inset: 0;
      z-index: 99998;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
    }
    #tp-success-modal.is-active { display: flex; }
    .tp-success-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(15,28,20,0.72);
      backdrop-filter: blur(8px);
    }
    .tp-success-box {
      position: relative;
      z-index: 2;
      background: #fff;
      border-radius: 20px;
      padding: 3rem 2.5rem;
      max-width: 460px;
      width: 100%;
      text-align: center;
      box-shadow: 0 24px 64px rgba(0,0,0,0.28);
      animation: popIn 0.4s cubic-bezier(0.22,1,0.36,1) both;
    }
    @keyframes popIn {
      from { opacity:0; transform:scale(0.88) translateY(20px); }
      to   { opacity:1; transform:scale(1)    translateY(0);    }
    }
    .tp-success-icon {
      width: 68px; height: 68px;
      border-radius: 50%;
      background: linear-gradient(135deg, #d4edde, #a8dbb8);
      display: flex; align-items: center; justify-content: center;
      margin: 0 auto 1.5rem;
    }
    .tp-success-icon svg { width:32px; height:32px; color:#1a6640; }
    .tp-success-box h2 {
      font-family: var(--font-serif,'Georgia',serif);
      font-size: 1.75rem; font-weight: 400;
      color: #1a2a20; margin-bottom: 0.625rem;
    }
    .tp-success-box p {
      font-size: 0.875rem; color: #697669;
      line-height: 1.7; margin-bottom: 1.75rem;
    }
    .tp-success-box .tp-close-btn {
      display: inline-flex; align-items: center;
      gap: 0.4rem; padding: 0 1.75rem;
      height: 48px; border-radius: 999px;
      background: #1f3d2e; color: #fff;
      font-size: 0.8125rem; font-weight: 500;
      border: none; cursor: pointer;
      transition: background 0.2s ease, transform 0.15s ease;
    }
    .tp-success-box .tp-close-btn:hover {
      background: #264836; transform: translateY(-2px);
    }

    /* ── Submit button loading state ── */
    .btn-loading {
      position: relative;
      pointer-events: none;
      opacity: 0.82;
    }
    .btn-loading::after {
      content: '';
      position: absolute;
      right: 1rem; top: 50%;
      width: 14px; height: 14px;
      margin-top: -7px;
      border: 2px solid rgba(255,255,255,0.4);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin 0.6s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    @media (max-width: 576px) {
      .tp-success-box { padding: 2rem 1.5rem; }
      #tp-toast-wrap .tp-toast { font-size: 0.75rem; padding: 0.65rem 1.1rem; }
    }
  `).appendTo('head');


  /* ══════════════════════════════════════════════════════════
   * TOAST ENGINE
   * ══════════════════════════════════════════════════════════ */
  if (!$('#tp-toast-wrap').length) {
    $('<div id="tp-toast-wrap"></div>').appendTo('body');
  }

  function showToast (message, type, duration) {
    type     = type     || 'info';
    duration = duration || 3800;

    const icons = {
      success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
      error  : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
      info   : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    };

    const $toast = $(`<div class="tp-toast tp-${type}">${icons[type] || ''}<span>${message}</span></div>`)
      .appendTo('#tp-toast-wrap');

    setTimeout(function () { $toast.addClass('is-show'); }, 20);

    setTimeout(function () {
      $toast.removeClass('is-show').addClass('is-hide');
      setTimeout(function () { $toast.remove(); }, 320);
    }, duration);
  }


  /* ══════════════════════════════════════════════════════════
   * SUCCESS MODAL ENGINE
   * ══════════════════════════════════════════════════════════ */
  if (!$('#tp-success-modal').length) {
    $(`
      <div id="tp-success-modal">
        <div class="tp-success-backdrop"></div>
        <div class="tp-success-box">
          <div class="tp-success-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
          <h2 id="tp-modal-title">All Done!</h2>
          <p  id="tp-modal-body">Your message has been sent.</p>
          <button class="tp-close-btn" id="tp-modal-close">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg>
            Great, Thank You!
          </button>
        </div>
      </div>
    `).appendTo('body');
  }

  function showSuccessModal (title, body) {
    $('#tp-modal-title').text(title || 'All Done!');
    $('#tp-modal-body').text(body   || '');
    $('#tp-success-modal').addClass('is-active');
    $('body').css('overflow', 'hidden');
  }

  $(document).on('click', '#tp-modal-close, .tp-success-backdrop', function () {
    $('#tp-success-modal').removeClass('is-active');
    $('body').css('overflow', '');
  });


  /* ══════════════════════════════════════════════════════════
   * VALIDATION HELPERS
   * ══════════════════════════════════════════════════════════ */
  function setError ($input, msg) {
    $input.removeClass('is-success').addClass('is-error');
    var $group = $input.closest('.field-group, .input-wrapper').closest('.field-group');
    if (!$group.length) $group = $input.parent();
    var $err = $group.find('.field-error-msg');
    if (!$err.length) {
      $err = $('<div class="field-error-msg"></div>').appendTo($group);
    }
    $err.text(msg).addClass('is-show');
  }

  function clearError ($input) {
    $input.removeClass('is-error').addClass('is-success');
    var $group = $input.closest('.field-group, .input-wrapper').closest('.field-group');
    if (!$group.length) $group = $input.parent();
    $group.find('.field-error-msg').removeClass('is-show');
  }

  function clearAll ($form) {
    $form.find('.field-input').removeClass('is-error is-success');
    $form.find('.field-error-msg').removeClass('is-show');
  }

  function isValidEmail (email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  }

  function isValidPhone (phone) {
    return phone.trim() === '' || /^[\+]?[\d\s\-\(\)]{7,20}$/.test(phone.trim());
  }

  // Live validation: clear error on input once the user types
  $(document).on('input change', '.field-input', function () {
    if ($(this).hasClass('is-error') && $(this).val().trim() !== '') {
      clearError($(this));
    }
  });


  /* ══════════════════════════════════════════════════════════
   * 1.  CONTACT FORM  (.auth-form on contact page)
   *     Detected by presence of a textarea & no auth-heading
   * ══════════════════════════════════════════════════════════ */
  $(document).on('submit', '.auth-form:not(#login-form):not(#register-form)', function (e) {
    e.preventDefault();
    var $form  = $(this);
    var $name  = $form.find('input[type=text]').first();
    var $email = $form.find('input[type=email]').first();
    var $msg   = $form.find('textarea').first();
    var $btn   = $form.find('[type=submit]');
    var valid  = true;

    clearAll($form);

    if ($name.length && !$name.val().trim()) {
      setError($name, 'Your name is required.'); valid = false;
    } else if ($name.length) { clearError($name); }

    if ($email.length && !$email.val().trim()) {
      setError($email, 'Email address is required.'); valid = false;
    } else if ($email.length && !isValidEmail($email.val())) {
      setError($email, 'Enter a valid email address.'); valid = false;
    } else if ($email.length) { clearError($email); }

    if ($msg.length && !$msg.val().trim()) {
      setError($msg, 'Please write a message before sending.'); valid = false;
    } else if ($msg.length && $msg.val().trim().length < 10) {
      setError($msg, 'Message is too short — add more detail.'); valid = false;
    } else if ($msg.length) { clearError($msg); }

    if (!valid) {
      showToast('Some fields need attention.', 'error');
      return;
    }

    $btn.addClass('btn-loading').text('Sending…');

    setTimeout(function () {
      $btn.removeClass('btn-loading').text('Send Message');
      $form[0].reset();
      clearAll($form);
      showSuccessModal(
        'Message Sent!',
        'Thank you for reaching out to Trogon\'s Perch. Our concierge team will respond within 24 hours.'
      );
    }, 1600);
  });


  /* ══════════════════════════════════════════════════════════
   * 4.  BOOKING MODAL STEP VALIDATION
   *     Validates each step before advancing
   * ══════════════════════════════════════════════════════════ */
  var $bookingModal = $('#booking-modal');

  if ($bookingModal.length) {
    var currentStep = 1;
    var totalSteps  = 5;
    var $steps      = $bookingModal.find('.booking-step');
    var $btnNext    = $bookingModal.find('#booking-next-btn');
    var $btnPrev    = $bookingModal.find('#booking-prev-btn');

    function renderStep () {
      $steps.each(function (i) {
        $(this).toggle(i + 1 === currentStep);
      });
      $bookingModal.find('[data-progress-step]').each(function (i) {
        $(this)
          .toggleClass('is-active', i + 1 === currentStep)
          .toggleClass('is-complete', i + 1 < currentStep);
      });
      if (typeof window.updateBookingSummary === 'function') window.updateBookingSummary();

      $btnPrev.toggle(currentStep > 1 && currentStep < 5);

      if (currentStep === 4) {
        $btnNext.text('Confirm Reservation');
      } else if (currentStep === 5) {
        $btnNext.hide();
      } else {
        $btnNext.text('Continue').show();
      }
    }

    function validateCurrentStep () {
      var $step = $steps.eq(currentStep - 1);

      if (currentStep === 1) {
        var $select = $step.find('select');
        if ($select.length && !$select.val()) {
          showToast('Please select an accommodation to continue.', 'error');
          return false;
        }
      }

      if (currentStep === 2) {
        var $checkin  = $step.find('input[type=date]').eq(0);
        var $checkout = $step.find('input[type=date]').eq(1);
        var today     = new Date().toISOString().split('T')[0];

        if (!$checkin.val()) {
          showToast('Please select a check-in date.', 'error');
          $checkin.addClass('is-error').focus();
          return false;
        }
        if ($checkin.val() < today) {
          showToast('Check-in date cannot be in the past.', 'error');
          $checkin.addClass('is-error').focus();
          return false;
        }
        if (!$checkout.val()) {
          showToast('Please select a check-out date.', 'error');
          $checkout.addClass('is-error').focus();
          return false;
        }
        if ($checkout.val() <= $checkin.val()) {
          showToast('Check-out must be after check-in date.', 'error');
          $checkout.addClass('is-error').focus();
          return false;
        }

        $checkin.removeClass('is-error').addClass('is-success');
        $checkout.removeClass('is-error').addClass('is-success');
      }

      if (currentStep === 3) {
        var $inputs = $step.find('input[required], input[type=email]');
        var allGood = true;

        $inputs.each(function () {
          var $inp = $(this);
          if (!$inp.val().trim()) {
            setError($inp, 'This field is required.');
            if (allGood) $inp.focus();
            allGood = false;
          } else if ($inp.attr('type') === 'email' && !isValidEmail($inp.val())) {
            setError($inp, 'Enter a valid email address.');
            if (allGood) $inp.focus();
            allGood = false;
          } else {
            clearError($inp);
          }
        });

        if (!allGood) {
          showToast('Please complete all guest information.', 'error');
          return false;
        }
      }

      return true;
    }

    $btnNext.off('click').on('click', function () {
      if (!validateCurrentStep()) return;

      if (currentStep === 4) {
        // Confirm step — show confirmation
        currentStep++;
        renderStep();
        // Generate reference
        var ref = 'TP-SIARGAO-' + Math.floor(100000 + Math.random() * 900000);
        $bookingModal.find('#booking-ref-number').text(ref);
        showToast('🎉 Reservation Confirmed! Booking ref: ' + ref, 'success', 5000);
        return;
      }

      if (currentStep < totalSteps) {
        currentStep++;
        renderStep();
        showToast('Step ' + currentStep + ' of ' + totalSteps, 'info', 1800);
      }
    });

    $btnPrev.off('click').on('click', function () {
      if (currentStep > 1) {
        currentStep--;
        renderStep();
      }
    });

    // Reset on modal open
    $(document).on('click', '[data-modal-target="booking-modal"]', function () {
      currentStep = 1;
      renderStep();
    });

    renderStep();
  }


  /* ══════════════════════════════════════════════════════════
   * 5.  NEWSLETTER FOOTER FORMS
   * ══════════════════════════════════════════════════════════ */
  $(document).on('submit', '.footer-newsletter-input', function (e) {
    e.preventDefault();
    var $form  = $(this);
    var $input = $form.find('input[type=email]');
    var val    = $input.val().trim();

    if (!val) {
      showToast('Please enter your email address.', 'error');
      $input.addClass('is-error').focus();
      return;
    }
    if (!isValidEmail(val)) {
      showToast('That doesn\'t look like a valid email.', 'error');
      $input.addClass('is-error').focus();
      return;
    }

    $input.removeClass('is-error').addClass('is-success');
    showToast('You\'re on the list! Welcome to the sanctum. 🌿', 'success', 4000);
    setTimeout(function () {
      $form[0].reset();
      $input.removeClass('is-success');
    }, 600);
  });

});
