(() => {
  const scriptUrl = document.currentScript?.src;
  if (!scriptUrl) {
    console.error('[Home splash] The splash script URL is unavailable.');
    return;
  }

  document.body.classList.add('home-splash-pending');

  const apiUrl = new URL('../../backend/api/auth/home-email-verification.php', scriptUrl);
  const freePreviewSessionKey = 'tp_home_free_preview';
  let verificationToastId = null;

  function hasFreePreviewSession() {
    try {
      return sessionStorage.getItem(freePreviewSessionKey) === '1';
    } catch (error) {
      console.warn('[Home splash] Could not read the free-preview session.', error);
      return false;
    }
  }

  function rememberFreePreviewSession() {
    try {
      sessionStorage.setItem(freePreviewSessionKey, '1');
    } catch (error) {
      console.warn('[Home splash] Could not remember the free-preview choice.', error);
    }
  }

  function showVerificationToast(type, title, message) {
    if (!window.TrogonsToast) return null;
    const options = { type, title, message };
    if (verificationToastId && window.TrogonsToast.update(verificationToastId, options)) {
      return verificationToastId;
    }
    verificationToastId = window.TrogonsToast.show(options);
    return verificationToastId;
  }

  function updateVerificationToast(id, options) {
    if (!window.TrogonsToast) return;
    if (id && window.TrogonsToast.update(id, options)) {
      verificationToastId = id;
      return;
    }
    verificationToastId = window.TrogonsToast.show(options);
  }

  async function loadSplash() {
    let verificationState = null;
    try {
      try {
        const stateResponse = await fetch(apiUrl, {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!stateResponse.ok) {
          throw new Error(`Email verification status request failed with HTTP ${stateResponse.status}.`);
        }

        verificationState = await stateResponse.json();
        if (verificationState.success && verificationState.verified) {
          document.body.classList.remove('home-splash-pending');
          return;
        }
      } catch (error) {
        console.error('[Home email verification] Could not check the current verification state.', error);
      }

      if (!verificationState?.registration_pending && hasFreePreviewSession()) {
        document.body.classList.remove('home-splash-pending');
        return;
      }

      const response = await fetch(new URL('../partials/home-splash.html', scriptUrl), {
        credentials: 'same-origin',
        cache: 'no-cache',
      });
      if (!response.ok) {
        throw new Error(`Splash content request failed with HTTP ${response.status}.`);
      }

      const template = document.createElement('template');
      template.innerHTML = await response.text();
      const splash = template.content.querySelector('.home-splash');
      if (!splash || template.content.querySelectorAll('.home-splash').length !== 1) {
        throw new Error('The splash content file must contain one .home-splash element.');
      }

      const intro = splash.querySelector('#home-splash-intro');
      const emailStep = splash.querySelector('#home-splash-email');
      const emailForm = splash.querySelector('#home-email-form');
      const codeForm = splash.querySelector('#home-email-code-form');
      const emailInput = splash.querySelector('#home-email-address');
      const codeInput = splash.querySelector('#home-email-code');
      const emailTitle = splash.querySelector('#home-splash-email-title');
      const emailCopy = splash.querySelector('#home-email-copy');
      const emailKicker = splash.querySelector('#home-email-kicker');
      const emailProgress = splash.querySelector('.home-splash__progress');
      const emailProgressStep = splash.querySelector('#home-email-step-email');
      const codeProgressStep = splash.querySelector('#home-email-step-code');
      const confirmedEmail = splash.querySelector('#home-email-confirmed');
      const confirmedEmailAddress = splash.querySelector('#home-email-confirmed-address');
      const status = splash.querySelector('#home-email-status');
      const accountActions = splash.querySelector('#home-email-actions');
      const accountLink = splash.querySelector('#home-email-account-link');
      const sendButton = splash.querySelector('#home-email-send');
      const enterButton = splash.querySelector('#home-splash-enter');
      const skipButton = splash.querySelector('#home-splash-skip');
      const continueButton = splash.querySelector('#home-email-continue');
      if (
        !intro || !emailStep || !emailForm || !codeForm || !emailInput || !codeInput ||
        !emailTitle || !emailCopy || !emailKicker || !emailProgress ||
        !emailProgressStep || !codeProgressStep ||
        !confirmedEmail || !confirmedEmailAddress || !status || !accountActions || !accountLink ||
        !sendButton || !enterButton || !skipButton || !continueButton
      ) {
        throw new Error('Splash content is missing required email verification controls.');
      }

      document.body.prepend(splash);
      document.body.classList.remove('home-splash-pending');
      document.body.classList.add('home-splash-open');
      const backgroundElements = Array.from(document.body.children)
        .filter(element => element !== splash)
        .map(element => ({ element, wasInert: element.inert }));
      backgroundElements.forEach(({ element }) => {
        element.inert = true;
      });

      const setInitialFocus = () => {
        enterButton.tabIndex = 0;
        skipButton.tabIndex = 0;
        enterButton.focus({ preventScroll: true });
      };

      let registrationVerification = false;
      let registrationCompleted = false;
      let registrationReturnEnabled = false;
      function setEmailStage(stage) {
        const isEmailStage = stage === 'email';
        const isCodeStage = stage === 'code';
        const isVerified = stage === 'verified';

        splash.setAttribute('aria-labelledby', 'home-splash-email-title');
        splash.setAttribute('aria-describedby', 'home-email-copy');
        emailProgress.setAttribute(
          'aria-label',
          isVerified ? 'Email verification complete' :
            isCodeStage ? 'Step 2 of 2: verification' : 'Step 1 of 2: email'
        );
        emailProgressStep.classList.toggle('is-current', isEmailStage);
        emailProgressStep.classList.toggle('is-complete', isCodeStage || isVerified);
        codeProgressStep.classList.toggle('is-current', isCodeStage);
        codeProgressStep.classList.toggle('is-complete', isVerified);
        emailProgressStep.removeAttribute('aria-current');
        codeProgressStep.removeAttribute('aria-current');

        if (isEmailStage) {
          emailProgressStep.setAttribute('aria-current', 'step');
          emailKicker.textContent = registrationVerification ? 'ACCOUNT SETUP' : 'YOUR RESORT PREVIEW';
          emailTitle.textContent = registrationVerification
            ? 'Verify your account'
            : "Explore Trogon's Perch";
          emailCopy.textContent = registrationVerification
            ? 'Send a one-time code to the email address you used to register and finish setting up your account.'
            : "Enter your email and we'll send you a one-time code to unlock the resort preview.";
        } else if (isCodeStage) {
          codeProgressStep.setAttribute('aria-current', 'step');
          emailKicker.textContent = registrationVerification ? 'ACCOUNT SETUP' : 'CHECK YOUR INBOX';
          emailTitle.textContent = registrationVerification
            ? 'Verify your account'
            : 'Enter your verification code';
          emailCopy.textContent = registrationVerification
            ? 'Enter the 6-digit code sent to your registration email. It expires in 10 minutes.'
            : 'Enter the 6-digit code sent to your email. The code is valid for 10 minutes.';
        } else if (isVerified) {
          emailKicker.textContent = registrationCompleted ? 'ACCOUNT VERIFIED' : 'EMAIL VERIFIED';
          emailTitle.textContent = registrationCompleted ? 'Your account is ready' : "You're all set";
          emailCopy.textContent = registrationCompleted
            ? "Your email is verified and you're signed in. Continue to explore Trogon's Perch."
            : "Your email is confirmed. Choose how you'd like to continue.";
        }
      }

      function showEmailStep() {
        intro.hidden = true;
        emailStep.hidden = false;
        enterButton.tabIndex = -1;
        skipButton.tabIndex = -1;
        emailInput.readOnly = false;
        setEmailStage('email');
        emailInput.focus({ preventScroll: true });
      }

      function showRegistrationVerification(state) {
        registrationVerification = true;
        intro.hidden = true;
        emailStep.hidden = false;
        enterButton.tabIndex = -1;
        skipButton.tabIndex = -1;
        emailInput.value = state.registration_email;
        emailInput.readOnly = true;

        const codeSent = state.registration_code_sent === true;
        codeForm.hidden = !codeSent;
        sendButton.textContent = codeSent ? 'Resend code' : 'Send code';
        setEmailStage(codeSent ? 'code' : 'email');
        status.textContent = codeSent
          ? 'A verification code has been sent. Check your inbox and spam folder.'
          : 'Send a verification code to finish creating your account.';
        showVerificationToast(
          codeSent ? 'info' : 'warning',
          codeSent ? 'Verify your account' : 'Verification code needed',
          codeSent
            ? 'A six-digit code was sent to your registration email. Enter it here to finish setting up your account.'
            : 'Your account was created, but a code has not been sent yet. Send one here to continue.'
        );
        (codeSent ? codeInput : sendButton).focus({ preventScroll: true });
      }

      if (verificationState?.registration_pending) {
        showRegistrationVerification(verificationState);
      } else {
        setInitialFocus();
      }

      let dismissed = false;
      function dismissSplash() {
        if (dismissed) return;
        dismissed = true;
        splash.classList.add('is-leaving');
        window.setTimeout(() => {
          splash.remove();
          document.body.classList.remove('home-splash-open');
          backgroundElements.forEach(({ element, wasInert }) => {
            element.inert = wasInert;
          });
          document.querySelector('.navbar-brand')?.focus({ preventScroll: true });
        }, 500);
      }

      function getRegistrationReturnPath() {
        let savedPath;
        try {
          savedPath = sessionStorage.getItem('tp_home_registration_return_to');
          sessionStorage.removeItem('tp_home_registration_return_to');
        } catch (error) {
          console.warn('[Home email verification] Could not restore the page after registration.', error);
          return null;
        }
        if (!savedPath) return null;

        try {
          const target = new URL(savedPath, window.location.origin);
          const allowedPath =
            /\/pages\/public\/booking\/step-(?:1-dates|2-select-room|3-guest-info|4-summary|5-confirmation)\.html$/.test(target.pathname) ||
            /\/pages\/public\/menu\/menu\.html$/.test(target.pathname) ||
            /\/pages\/public\/accommodations\/accommodations\.html$/.test(target.pathname) ||
            /\/index\.html$/.test(target.pathname) ||
            target.pathname.endsWith('/');
          return target.origin === window.location.origin && allowedPath ? target.href : null;
        } catch (error) {
          console.warn('[Home email verification] The saved return page is invalid.', error);
          return null;
        }
      }

      splash.addEventListener('click', event => {
        if (event.target.closest('#home-splash-enter')) {
          showEmailStep();
        } else if (event.target.closest('#home-splash-skip')) {
          rememberFreePreviewSession();
          dismissSplash();
        }
      });

      emailInput.addEventListener('input', () => {
        if (codeForm.hidden) return;
        codeForm.hidden = true;
        codeInput.value = '';
        sendButton.textContent = 'Send code';
        status.classList.remove('is-error');
        status.textContent = '';
        setEmailStage('email');
      });

      emailForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (!emailInput.reportValidity()) {
          showVerificationToast('warning', 'Enter a valid email address', 'We need a valid email to send your verification code.');
          return;
        }

        const email = emailInput.value.trim().toLowerCase();
        sendButton.disabled = true;
        status.classList.remove('is-error');
        status.textContent = 'Sending your verification code…';
        const toastId = showVerificationToast(
          'progress',
          'Sending your verification code…',
          'We are preparing a six-digit code for your email.'
        );
        try {
          const sendResponse = await fetch(apiUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'send', email }),
          });
          const result = await sendResponse.json();
          if (!sendResponse.ok || !result.success) {
            throw new Error(result.message || 'The verification code could not be sent.');
          }
          status.textContent = result.message;
          sendButton.textContent = 'Resend code';
          codeForm.hidden = false;
          setEmailStage('code');
          codeInput.focus({ preventScroll: true });
          updateVerificationToast(toastId, {
            type: 'info',
            title: 'Check your email',
            message: result.message || 'Enter the six-digit code we sent to your email address.',
          });
        } catch (error) {
          status.classList.add('is-error');
          status.textContent = error.message || 'Could not send the verification code. Please try again.';
          updateVerificationToast(toastId, {
            type: 'error',
            title: 'Could not send the code',
            message: status.textContent,
          });
          console.error('[Home email verification] Could not send code.', error);
        } finally {
          sendButton.disabled = false;
        }
      });

      codeForm.addEventListener('submit', async event => {
        event.preventDefault();
        if (!codeInput.reportValidity()) {
          showVerificationToast('warning', 'Enter the six-digit code', 'Check your email and enter the complete verification code.');
          return;
        }

        const email = emailInput.value.trim().toLowerCase();
        const code = codeInput.value.trim();
        const verifyButton = splash.querySelector('#home-email-verify');
        verifyButton.disabled = true;
        status.classList.remove('is-error');
        status.textContent = 'Verifying your email…';
        const toastId = showVerificationToast(
          'progress',
          'Verifying your email…',
          'We are checking your six-digit verification code.'
        );
        try {
          const verifyResponse = await fetch(apiUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'verify', email, code }),
          });
          const result = await verifyResponse.json();
          if (!verifyResponse.ok || !result.success) {
            throw new Error(result.message || 'The verification code could not be verified.');
          }

          const accountUrl = new URL(
            result.account_exists ? '../../pages/auth/login/login.html' : '../../pages/auth/register/register.html',
            scriptUrl
          );
          try {
            if (result.newly_registered) {
              sessionStorage.removeItem('tp_home_verified_email');
            } else {
              sessionStorage.setItem('tp_home_verified_email', email);
            }
          } catch (storageError) {
            console.warn('[Home email verification] Could not preserve the verified address for sign-in.', storageError);
          }
          accountLink.href = accountUrl.href;
          accountLink.textContent = result.account_exists
            ? 'Sign in to your account'
            : 'Create your account';
          registrationCompleted =
            result.newly_registered === true || result.already_authenticated === true;
          registrationReturnEnabled = result.newly_registered === true;
          accountLink.hidden = registrationCompleted;
          accountActions.classList.toggle('is-single', registrationCompleted);
          confirmedEmailAddress.textContent = email;
          confirmedEmail.hidden = false;
          emailForm.hidden = true;
          codeForm.hidden = true;
          accountActions.hidden = false;
          setEmailStage('verified');
          status.textContent = registrationCompleted
            ? "Your account is verified and you're signed in."
            : 'Email address verified successfully.';
          updateVerificationToast(toastId, {
            type: 'success',
            title: registrationCompleted ? 'Account verified' : 'Email verified',
            message: registrationCompleted
              ? "Your account is ready. You're signed in and can continue."
              : 'Your email is verified. Continue to sign in or create your account.',
            ...(registrationCompleted ? {} : {
              action: { label: accountLink.textContent, href: accountUrl.href },
            }),
          });
          continueButton.focus({ preventScroll: true });
        } catch (error) {
          status.classList.add('is-error');
          status.textContent = error.message || 'The verification code could not be verified.';
          updateVerificationToast(toastId, {
            type: 'error',
            title: 'Code could not be verified',
            message: status.textContent,
          });
          console.error('[Home email verification] Could not verify code.', error);
        } finally {
          verifyButton.disabled = false;
        }
      });

      continueButton.addEventListener('click', () => {
        const returnPath = registrationReturnEnabled ? getRegistrationReturnPath() : null;
        if (returnPath) {
          window.location.href = returnPath;
          return;
        }
        dismissSplash();
      });
      splash.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const focusable = Array.from(splash.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), a[href]'
        )).filter(element => !element.closest('[hidden]') && element.tabIndex !== -1);
        if (focusable.length === 0) return;

        const currentIndex = focusable.indexOf(document.activeElement);
        const nextIndex = event.shiftKey
          ? (currentIndex <= 0 ? focusable.length - 1 : currentIndex - 1)
          : (currentIndex === focusable.length - 1 ? 0 : currentIndex + 1);
        event.preventDefault();
        focusable[nextIndex].focus();
      });
    } catch (error) {
      document.body.classList.remove('home-splash-pending');
      console.error('[Home splash] Could not load the intro or email gate.', error);
      const errorSurface = document.createElement('main');
      errorSurface.setAttribute('role', 'alert');
      errorSurface.style.cssText = 'max-width:38rem;margin:12vh auto;padding:2rem;font:16px/1.6 sans-serif;color:#183728;';
      errorSurface.textContent = 'The email verification screen could not load. Please refresh the page or contact support.';
      document.body.replaceChildren(errorSurface);
    }
  }

  loadSplash();
})();
