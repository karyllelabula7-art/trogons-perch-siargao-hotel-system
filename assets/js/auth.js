/* ============================================================
   TROGON'S PERCH — AUTH JAVASCRIPT
   Handles: password toggle, strength meter, register & login
   ============================================================ */

// ── Path to PHP API (relative to every auth page) ────────────
const API_BASE = '../../../backend/api/auth/';
const USE_LOCAL_PYTHON_API = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const AUTH_API_BASE = USE_LOCAL_PYTHON_API
  ? `http://${window.location.hostname}:8000/api/auth/`
  : API_BASE;

function getBookingReturnPath() {
  const returnTo = sessionStorage.getItem('tp_booking_return_to');
  if (!returnTo) return null;

  const target = new URL(returnTo, window.location.origin);
  if (
    target.origin !== window.location.origin ||
    !(/\/pages\/public\/booking\/step-(?:1-dates|2-select-room|3-guest-info|4-summary|5-confirmation)\.html$/.test(target.pathname) ||
      /\/pages\/public\/menu\/menu\.html$/.test(target.pathname) ||
      /\/pages\/public\/accommodations\/accommodations\.html$/.test(target.pathname) ||
      /\/index\.html$/.test(target.pathname) ||
      target.pathname.endsWith('/'))
  ) {
    sessionStorage.removeItem('tp_booking_return_to');
    return null;
  }

  sessionStorage.removeItem('tp_booking_return_to');
  return target.href;
}

window.getBookingReturnPath = getBookingReturnPath;

document.addEventListener('DOMContentLoaded', () => {
  function showAuthToast(type, title, message) {
    if (!window.TrogonsToast) return null;
    return window.TrogonsToast.show({ type, title, message });
  }

  function updateAuthToast(id, options) {
    if (id && window.TrogonsToast) window.TrogonsToast.update(id, options);
  }

  let emailFromLink = new URLSearchParams(window.location.search).get('email');
  if (!emailFromLink) {
    try {
      emailFromLink = sessionStorage.getItem('tp_home_verified_email');
      sessionStorage.removeItem('tp_home_verified_email');
    } catch (error) {
      console.warn('[Authentication] Could not read the verified email address.', error);
    }
  }
  if (emailFromLink && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailFromLink)) {
    const emailInput = document.getElementById('email');
    if (emailInput && !emailInput.value) emailInput.value = emailFromLink;
  }

  /* ── Password Show/Hide Toggle ── */
  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const wrapper = btn.closest('.input-wrapper');
      const input   = wrapper.querySelector('.field-input');
      if (!input) return;

      const isPassword = input.type === 'password';
      input.type      = isPassword ? 'text' : 'password';
      btn.textContent = isPassword ? 'HIDE' : 'SHOW';
    });
  });

  /* ── Password Strength Meter ── */
  const pwInput     = document.getElementById('password');
  const strengthBar = document.getElementById('pw-strength-bar');
  const strengthTxt = document.getElementById('pw-strength-text');

  if (pwInput && strengthBar) {
    pwInput.addEventListener('input', () => {
      const val      = pwInput.value;
      const score    = getPasswordScore(val);
      const segments = strengthBar.querySelectorAll('.pw-strength-bar__segment');
      const labels   = ['', 'Weak', 'Fair', 'Good', 'Strong'];
      const classes  = ['', 'active-weak', 'active-fair', 'active-good', 'active-strong'];

      segments.forEach((seg, idx) => {
        seg.className = 'pw-strength-bar__segment';
        if (idx < score) seg.classList.add(classes[score]);
      });

      if (strengthTxt) {
        strengthTxt.innerHTML = val.length
          ? `Password strength: <span>${labels[score]}</span>`
          : '';
      }
    });
  }

  function getPasswordScore(pw, minimumLength = 8) {
    let score = 0;
    if (pw.length >= minimumLength)              score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw))   score++;
    if (/\d/.test(pw))                            score++;
    if (/[^A-Za-z0-9\s]/.test(pw))               score++;
    return score;
  }

  /* ── Input: filled class ── */
  document.querySelectorAll('.field-input').forEach(input => {
    const update = () => {
      input.classList.toggle('is-filled', input.value.length > 0);
    };
    input.addEventListener('input', update);
    update();
  });

  /* ── Utility: show/hide inline error ── */
  function setError(inputId, message) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const wrapper = input.closest('.field-group');
    if (!wrapper) return;

    // Remove any old error
    wrapper.querySelectorAll('.field-error').forEach(e => e.remove());
    input.classList.remove('is-invalid');

    if (message) {
      input.classList.add('is-invalid');
      const err = document.createElement('p');
      err.className   = 'field-error';
      err.textContent = message;
      wrapper.appendChild(err);
    }
  }

  function clearErrors() {
    document.querySelectorAll('.field-error').forEach(e => e.remove());
    document.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
  }

  /* ── Utility: set button loading state ── */
  function setBtnLoading(btn, loading, originalText) {
    btn.disabled       = loading;
    btn.style.opacity  = loading ? '0.75' : '1';
    btn.textContent    = loading ? 'Please wait…' : originalText;
  }

  /* ── Utility: show global form message ── */
  function showFormMessage(form, message, type = 'error') {
    let msgEl = form.querySelector('.form-global-message');
    if (!msgEl) {
      msgEl = document.createElement('p');
      msgEl.className = 'form-global-message';
      form.insertBefore(msgEl, form.firstChild);
    }
    msgEl.textContent  = message;
    msgEl.dataset.type = type; // 'error' | 'success'
    msgEl.style.cssText = type === 'success'
      ? 'color:#4ade80;font-size:.875rem;margin-bottom:1rem;'
      : 'color:#f87171;font-size:.875rem;margin-bottom:1rem;';
  }

  /* ══════════════════════════════════════════════════════════
     REGISTER FORM
  ══════════════════════════════════════════════════════════ */
  const registerForm = document.getElementById('register-form');

  if (registerForm) {
    registerForm.addEventListener('submit', async e => {
      e.preventDefault();
      clearErrors();

      const btn          = registerForm.querySelector('#btn-register');
      const originalText = btn.textContent;

      // ── Client-side validation ──
      const firstName       = document.getElementById('first-name').value.trim();
      const lastName        = document.getElementById('last-name').value.trim();
      const email           = document.getElementById('email').value.trim();
      const phone           = document.getElementById('phone')?.value.trim() || '';
      const password        = document.getElementById('password').value;
      const confirmPassword = document.getElementById('confirm-password').value;
      const termsChecked    = document.getElementById('agree-terms')?.checked;

      let hasError = false;

      if (!firstName) { setError('first-name', 'First name is required.'); hasError = true; }
      if (!lastName)  { setError('last-name',  'Last name is required.');  hasError = true; }
      if (!email)     { setError('email', 'Email address is required.');   hasError = true; }
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError('email', 'Please enter a valid email address.');
        hasError = true;
      }
      if (!password) { setError('password', 'Password is required.'); hasError = true; }
      else if (password.length < 8) {
        setError('password', 'Password must be at least 8 characters.');
        hasError = true;
      }
      if (password !== confirmPassword) {
        setError('confirm-password', 'Passwords do not match.');
        hasError = true;
      }
      if (!termsChecked) {
        showFormMessage(registerForm, 'You must agree to the Terms of Service.');
        hasError = true;
      }

      if (hasError) {
        showAuthToast('warning', 'Check your account details', 'Correct the highlighted fields before creating your account.');
        return;
      }

      // ── Send to PHP API ──
      setBtnLoading(btn, true, originalText);
      const toastId = showAuthToast('progress', 'Creating your account…', 'Please wait while we securely set up your account.');

      try {
        const response = await fetch(AUTH_API_BASE + (USE_LOCAL_PYTHON_API ? 'register' : 'register.php'), {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ first_name: firstName, last_name: lastName,
                                  email, phone, password, confirm_password: confirmPassword })
        });

        const result = await response.json();

        if (result.success) {
          if (result.email_verification_required === true) {
            updateAuthToast(toastId, {
              type: 'progress',
              title: 'Sending your verification code…',
              message: 'We are sending a six-digit code to your email address.',
            });
            try {
              const returnPath = getBookingReturnPath();
              if (returnPath) {
                sessionStorage.setItem('tp_home_registration_return_to', returnPath);
              }
            } catch (storageError) {
              console.warn('[Register] Could not preserve the page to return to after verification.', storageError);
            }

            let verificationSent = false;
            try {
              const verificationResponse = await fetch(API_BASE + 'home-email-verification.php', {
                method: 'POST',
                credentials: 'same-origin',
                cache: 'no-store',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'send', email: email.toLowerCase() }),
              });
              const verificationResult = await verificationResponse.json();
              if (!verificationResponse.ok || !verificationResult.success) {
                throw new Error(verificationResult.message || 'The verification code could not be sent.');
              }
              verificationSent = true;
            } catch (verificationError) {
              console.error('[Register] Could not send the verification code.', verificationError);
            }

            showFormMessage(
              registerForm,
              verificationSent
                ? 'Account created. Verify your email on the next screen to finish setting it up.'
                : 'Account created, but the code could not be sent yet. You can retry on the next screen.',
              verificationSent ? 'success' : 'error'
            );
            updateAuthToast(toastId, {
              type: verificationSent ? 'success' : 'warning',
              title: verificationSent ? 'Check your email' : 'Account created; code not sent',
              message: verificationSent
                ? 'Your account is ready for verification. Enter the code on the next screen.'
                : 'Your account was created. You can retry sending the verification code on the next screen.',
            });
            btn.textContent = '✓ Continue to verification…';
            setTimeout(() => {
              window.location.href = new URL('../../../index.html', window.location.href).href;
            }, 700);
            return;
          }

          showFormMessage(registerForm, result.message, 'success');
          updateAuthToast(toastId, {
            type: 'success',
            title: 'Account created',
            message: result.message || 'Your account has been created.',
          });
          btn.textContent = '✓ Redirecting…';
          setTimeout(() => {
            window.location.href = getBookingReturnPath() ||
              result.redirect || '../customer/dashboard/dashboard.html';
          }, 1000);
        } else {
          setBtnLoading(btn, false, originalText);
          showFormMessage(registerForm, result.message, 'error');
          updateAuthToast(toastId, {
            type: 'error',
            title: 'Account could not be created',
            message: result.message || 'Please review your details and try again.',
          });
        }

      } catch (err) {
        setBtnLoading(btn, false, originalText);
        showFormMessage(registerForm, 'Network error. Please check your connection and try again.', 'error');
        updateAuthToast(toastId, {
          type: 'error',
          title: 'Registration failed',
          message: 'Network error. Please check your connection and try again.',
        });
        console.error('[Register]', err);
      }
    });
  }

  /* ══════════════════════════════════════════════════════════
     LOGIN FORM
  ══════════════════════════════════════════════════════════ */
  const loginForm = document.getElementById('login-form');

  if (loginForm) {
    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      clearErrors();

      const btn          = loginForm.querySelector('#btn-login');
      const originalText = btn.textContent;

      const email    = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const remember = document.getElementById('remember-me')?.checked || false;

      let hasError = false;

      if (!email) { setError('email', 'Email address is required.'); hasError = true; }
      if (!password) { setError('password', 'Password is required.'); hasError = true; }

      if (hasError) {
        showAuthToast('warning', 'Enter your sign-in details', 'Provide your email address and password to continue.');
        return;
      }

      // ── Send to PHP API ──
      setBtnLoading(btn, true, originalText);
      const toastId = showAuthToast('progress', 'Signing you in…', 'We are securely checking your account details.');

      try {
        const response = await fetch(AUTH_API_BASE + (USE_LOCAL_PYTHON_API ? 'login' : 'login.php'), {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, remember })
        });

        const result = await response.json();

        if (result.success) {
          showFormMessage(loginForm, result.message, 'success');
          updateAuthToast(toastId, {
            type: 'success',
            title: 'Signed in successfully',
            message: result.message || 'Taking you to your account…',
          });
          btn.textContent = '✓ Redirecting…';
          setTimeout(() => {
            window.location.href = getBookingReturnPath() || result.redirect || '../../../index.html';
          }, 800);
        } else {
          setBtnLoading(btn, false, originalText);
          showFormMessage(loginForm, result.message, 'error');
          const errorMessage = result.message || 'Check your email and password, then try again.';
          updateAuthToast(toastId, {
            type: 'error',
            title: 'Sign-in failed',
            message: errorMessage,
            ...(errorMessage.toLowerCase().includes('verify your email') ? {
              action: { label: 'Verify email', href: '../../../index.html' },
            } : {}),
          });
        }

      } catch (err) {
        setBtnLoading(btn, false, originalText);
        showFormMessage(loginForm, 'Network error. Please check your connection and try again.', 'error');
        updateAuthToast(toastId, {
          type: 'error',
          title: 'Could not sign in',
          message: 'Network error. Please check your connection and try again.',
        });
        console.error('[Login]', err);
      }
    });
  }

  /* ── Password recovery and reset forms ── */
  const forgotForm = document.getElementById('forgot-form');
  const verifyForm = document.getElementById('verify-form');
  const resetForm = document.getElementById('reset-form');
  const recoveryMessage = document.getElementById('password-recovery-message');

  function showRecoveryMessage(message, type = 'error') {
    if (!recoveryMessage) return;
    recoveryMessage.textContent = message;
    recoveryMessage.dataset.type = type;
    recoveryMessage.style.cssText = type === 'success'
      ? 'color:#4ade80;font-size:.875rem;margin:1rem 0;'
      : 'color:#f87171;font-size:.875rem;margin:1rem 0;';
  }

  async function submitRecoveryForm(button, endpoint, payload, toastCopy) {
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'Please wait…';
    showRecoveryMessage('');
    const toastId = showAuthToast(
      'progress',
      toastCopy.progressTitle,
      toastCopy.progressMessage
    );

    try {
      const response = await fetch(API_BASE + endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        const errorMessage = result.message || 'The request could not be completed. Please try again.';
        showRecoveryMessage(errorMessage);
        updateAuthToast(toastId, {
          type: 'error',
          title: toastCopy.errorTitle,
          message: errorMessage,
        });
        return;
      }

      showRecoveryMessage(result.message, 'success');
      updateAuthToast(toastId, {
        type: 'success',
        title: toastCopy.successTitle,
        message: result.message || toastCopy.successMessage,
      });
      return true;
    } catch (error) {
      console.error('[Password Recovery]', error);
      showRecoveryMessage('Network error. Please check your connection and try again.');
      updateAuthToast(toastId, {
        type: 'error',
        title: toastCopy.errorTitle,
        message: 'Network error. Please check your connection and try again.',
      });
      return false;
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  if (forgotForm && verifyForm && resetForm) {
    let recoveryEmail = '';
    let verifiedCode = '';
    let resendTimer = null;
    const resendButton = document.getElementById('btn-resend-code');
    const codeInput = document.getElementById('recovery-code');
    const newPasswordInput = document.getElementById('new-password');
    const confirmPasswordInput = document.getElementById('confirm-password');
    const strengthBar = document.getElementById('reset-pw-strength-bar');
    const strengthText = document.getElementById('reset-pw-strength-text');
    const suggestButton = document.getElementById('btn-suggest-password');
    const stepLabel = document.getElementById('recovery-section-label');
    const heading = document.getElementById('recovery-heading');
    const subtext = document.getElementById('recovery-subtext');
    const stepCopy = [
      {
        label: 'Password Recovery · Step 1 of 3',
        heading: 'Reset Password',
        subtext: 'Enter the email address associated with your sanctuary account and we will send a six-digit verification code.',
      },
      {
        label: 'Password Recovery · Step 2 of 3',
        heading: 'Verify Your Email',
        subtext: 'Enter the six-digit code we sent to your email address. The code expires in 10 minutes.',
      },
      {
        label: 'Password Recovery · Step 3 of 3',
        heading: 'Choose a New Password',
        subtext: 'Your email is verified. Create a new password for your account.',
      },
    ];

    function updateResetPasswordStrength() {
      const password = newPasswordInput.value;
      const score = getPasswordScore(password, 12);
      const labels = ['Weak', 'Weak', 'Fair', 'Almost strong', 'Strong'];
      const classes = ['active-weak', 'active-weak', 'active-fair', 'active-good', 'active-strong'];

      strengthBar.querySelectorAll('.pw-strength-bar__segment').forEach((segment, index) => {
        segment.className = 'pw-strength-bar__segment';
        if (index < score) segment.classList.add(classes[score]);
      });

      strengthText.innerHTML = password.length
        ? `Password strength: <span>${labels[score]}</span>`
        : '';
    }

    newPasswordInput.addEventListener('input', updateResetPasswordStrength);
    updateResetPasswordStrength();

    suggestButton.addEventListener('click', () => {
      if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') {
        showRecoveryMessage('Password suggestions are unavailable in this browser. Please create your own strong password.');
        showAuthToast('warning', 'Password suggestion unavailable', 'Create a strong password manually and keep it somewhere safe.');
        return;
      }

      function randomIndex(maximum) {
        const limit = Math.floor(256 / maximum) * maximum;
        const value = new Uint8Array(1);
        do {
          window.crypto.getRandomValues(value);
        } while (value[0] >= limit);
        return value[0] % maximum;
      }

      const characterSets = [
        'ABCDEFGHJKLMNPQRSTUVWXYZ',
        'abcdefghijkmnopqrstuvwxyz',
        '23456789',
        '!@#$%^&*()-_=+?',
      ];
      const allCharacters = characterSets.join('');
      const suggestedCharacters = characterSets.map(characters => characters[randomIndex(characters.length)]);
      while (suggestedCharacters.length < 18) {
        suggestedCharacters.push(allCharacters[randomIndex(allCharacters.length)]);
      }
      for (let index = suggestedCharacters.length - 1; index > 0; index--) {
        const swapIndex = randomIndex(index + 1);
        [suggestedCharacters[index], suggestedCharacters[swapIndex]] =
          [suggestedCharacters[swapIndex], suggestedCharacters[index]];
      }

      const suggestedPassword = suggestedCharacters.join('');
      newPasswordInput.value = suggestedPassword;
      confirmPasswordInput.value = suggestedPassword;
      newPasswordInput.dispatchEvent(new Event('input', { bubbles: true }));
      confirmPasswordInput.dispatchEvent(new Event('input', { bubbles: true }));
      showRecoveryMessage('A strong password was added to both fields. Keep it somewhere safe.', 'success');
      showAuthToast('success', 'Strong password ready', 'A suggested password was added to both password fields.');
      newPasswordInput.focus();
    });

    function showRecoveryStep(step) {
      [forgotForm, verifyForm, resetForm].forEach((form, index) => {
        form.hidden = index !== step - 1;
      });

      document.querySelectorAll('[data-recovery-step]').forEach((item, index) => {
        const isCurrent = index + 1 === step;
        item.classList.toggle('is-current', isCurrent);
        item.classList.toggle('is-complete', index + 1 < step);
        if (isCurrent) {
          item.setAttribute('aria-current', 'step');
        } else {
          item.removeAttribute('aria-current');
        }
      });

      const copy = stepCopy[step - 1];
      stepLabel.textContent = copy.label;
      heading.textContent = copy.heading;
      subtext.textContent = copy.subtext;
    }

    showRecoveryStep(1);

    function startResendCooldown() {
      let secondsRemaining = 60;
      window.clearInterval(resendTimer);
      resendButton.disabled = true;
      resendButton.textContent = `Resend Code (${secondsRemaining}s)`;
      resendTimer = window.setInterval(() => {
        secondsRemaining -= 1;
        if (secondsRemaining <= 0) {
          window.clearInterval(resendTimer);
          resendButton.disabled = false;
          resendButton.textContent = 'Resend Code';
          return;
        }
        resendButton.textContent = `Resend Code (${secondsRemaining}s)`;
      }, 1000);
    }

    forgotForm.addEventListener('submit', event => {
      event.preventDefault();
      const emailInput = document.getElementById('recovery-email');
      const email = emailInput.value.trim();
      if (!emailInput.checkValidity()) {
        emailInput.reportValidity();
        showAuthToast('warning', 'Enter a valid email address', 'We need a valid email to send your verification code.');
        return;
      }

      recoveryEmail = email;
      submitRecoveryForm(
        document.getElementById('btn-send-reset'),
        'request-password-reset.php',
        { email },
        {
          progressTitle: 'Sending your verification code…',
          progressMessage: 'We are securely preparing your password-reset email.',
          successTitle: 'Check your email',
          successMessage: 'If an active account uses that email, a verification code will be sent.',
          errorTitle: 'Could not send the code',
        }
      ).then(sent => {
        if (!sent) return;
        verifiedCode = '';
        codeInput.value = '';
        showRecoveryStep(2);
        codeInput.focus();
        startResendCooldown();
      });
    });

    verifyForm.addEventListener('submit', event => {
      event.preventDefault();
      const code = codeInput.value.trim();
      if (!/^[0-9]{6}$/.test(code)) {
        showRecoveryMessage('Enter the 6-digit code from your email.');
        showAuthToast('warning', 'Check your verification code', 'Enter the six-digit code from your email.');
        codeInput.focus();
        return;
      }

      submitRecoveryForm(
        document.getElementById('btn-verify-code'),
        'verify-password-reset-code.php',
        { email: recoveryEmail, code },
        {
          progressTitle: 'Verifying your email…',
          progressMessage: 'We are checking your six-digit verification code.',
          successTitle: 'Email verified',
          successMessage: 'Choose a new password to finish recovering your account.',
          errorTitle: 'Code could not be verified',
        }
      ).then(verified => {
        if (!verified) return;
        verifiedCode = code;
        showRecoveryStep(3);
        document.getElementById('new-password').focus();
      });
    });

    resetForm.addEventListener('submit', event => {
      event.preventDefault();
      if (!verifiedCode) {
        showRecoveryStep(2);
        showRecoveryMessage('Verify the code from your email before choosing a new password.');
        showAuthToast('warning', 'Verify your email first', 'Enter the six-digit code before choosing a new password.');
        codeInput.focus();
        return;
      }

      const password = document.getElementById('new-password').value;
      const confirmPassword = document.getElementById('confirm-password').value;
      if (password.length < 12 || password.length > 72) {
        showRecoveryMessage('Password must be between 12 and 72 characters.');
        showAuthToast('warning', 'Password length is not valid', 'Use a password between 12 and 72 characters.');
        newPasswordInput.focus();
        return;
      }
      if (getPasswordScore(password, 12) < 4) {
        showRecoveryMessage('Use uppercase and lowercase letters, a number, and a symbol for a strong password.');
        showAuthToast('warning', 'Choose a stronger password', 'Use uppercase and lowercase letters, a number, and a symbol.');
        newPasswordInput.focus();
        return;
      }
      if (password !== confirmPassword) {
        showRecoveryMessage('Passwords do not match.');
        showAuthToast('warning', 'Passwords do not match', 'Enter the same new password in both fields.');
        confirmPasswordInput.focus();
        return;
      }

      submitRecoveryForm(
        document.getElementById('btn-reset-password'),
        'reset-password.php',
        { email: recoveryEmail, code: verifiedCode, password, confirm_password: confirmPassword },
        {
          progressTitle: 'Updating your password…',
          progressMessage: 'We are securely saving your new password.',
          successTitle: 'Password updated',
          successMessage: 'Your password has been updated. You can now sign in.',
          errorTitle: 'Password could not be updated',
        }
      ).then(updated => {
        if (updated) {
          resetForm.hidden = true;
          verifiedCode = '';
          window.setTimeout(() => {
            window.location.href = '../login/login.html';
          }, 1200);
        }
      });
    });

    document.getElementById('btn-change-email').addEventListener('click', () => {
      window.clearInterval(resendTimer);
      resendButton.disabled = false;
      resendButton.textContent = 'Resend Code';
      recoveryEmail = '';
      verifiedCode = '';
      codeInput.value = '';
      showRecoveryMessage('');
      showRecoveryStep(1);
      document.getElementById('recovery-email').focus();
    });

    document.getElementById('btn-back-to-code').addEventListener('click', () => {
      verifiedCode = '';
      showRecoveryMessage('');
      showRecoveryStep(2);
      codeInput.focus();
    });

    resendButton.addEventListener('click', () => {
      if (!recoveryEmail) return;
      submitRecoveryForm(
        resendButton,
        'request-password-reset.php',
        { email: recoveryEmail },
        {
          progressTitle: 'Resending your verification code…',
          progressMessage: 'We are preparing another code for your email.',
          successTitle: 'New code sent',
          successMessage: 'Check your inbox and spam folder for the new code.',
          errorTitle: 'Could not resend the code',
        }
      ).then(sent => {
        if (sent) {
          verifiedCode = '';
          codeInput.value = '';
          startResendCooldown();
          codeInput.focus();
        }
      });
    });
  }

});
