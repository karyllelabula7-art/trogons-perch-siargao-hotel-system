import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {
  browserSessionPersistence,
  FacebookAuthProvider,
  GoogleAuthProvider,
  getRedirectResult,
  getAuth,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { firebaseConfig } from './firebase-config.js';

const requiredConfig = ['apiKey', 'authDomain', 'projectId', 'appId'];
const configured = requiredConfig.every((key) => (
  typeof firebaseConfig[key] === 'string' &&
  firebaseConfig[key].trim() !== '' &&
  !firebaseConfig[key].includes('REPLACE')
));
const message = document.getElementById('social-login-message');
const buttons = [...document.querySelectorAll('[data-firebase-provider]')];
const redirectProviderKey = 'tp_firebase_redirect_provider';
const pendingRedirectProvider = sessionStorage.getItem(redirectProviderKey) || '';
let firebaseAuth = null;
let initializationFailed = false;
let persistenceFailed = false;

if (configured) {
  try {
    firebaseAuth = getAuth(initializeApp(firebaseConfig));
  } catch (error) {
    initializationFailed = true;
    console.error('[Firebase initialization]', error);
  }
}

if (firebaseAuth) {
  try {
    await setPersistence(
      firebaseAuth,
      pendingRedirectProvider === 'facebook.com' ? browserSessionPersistence : inMemoryPersistence
    );
  } catch (error) {
    persistenceFailed = true;
    console.error('[Firebase persistence]', error);
  }
}

function showMessage(text, isError = false) {
  if (!message) return;
  message.textContent = text;
  message.style.cssText = isError
    ? 'color:#f87171;font-size:.875rem;margin-top:.75rem;'
    : 'color:#4ade80;font-size:.875rem;margin-top:.75rem;';
}

function showSocialToast(type, title, messageText) {
  if (!window.TrogonsToast) return null;
  return window.TrogonsToast.show({ type, title, message: messageText });
}

function updateSocialToast(id, options) {
  if (id && window.TrogonsToast) window.TrogonsToast.update(id, options);
}

function getErrorMessage(error) {
  switch (error.code) {
    case 'auth/popup-closed-by-user':
      return 'Facebook sign-in was closed before it finished. Please try again.';
    case 'auth/redirect-cancelled-by-user':
      return 'Facebook sign-in was cancelled before it finished. Please try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already uses this email. Sign in with your existing method first.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups and try again.';
    case 'auth/unauthorized-domain':
      return 'This website domain is not authorized in Firebase Authentication settings.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled in Firebase Authentication.';
    case 'auth/invalid-oauth-client-id':
      return 'Facebook sign-in is misconfigured. Check the Facebook App ID and OAuth redirect URI in Firebase and Meta settings.';
    default:
      return 'Social sign-in could not be completed. Please try again.';
  }
}

function setButtonsDisabled(disabled) {
  buttons.forEach((item) => {
    if (disabled) {
      item.setAttribute('aria-disabled', 'true');
      item.style.pointerEvents = 'none';
      item.style.opacity = '0.65';
      return;
    }
    item.removeAttribute('aria-disabled');
    item.style.pointerEvents = '';
    item.style.opacity = '';
  });
}

function showSocialError(error, toastId) {
  console.error('[Firebase sign-in]', error);
  const errorMessage = error.message && !error.code ? error.message : getErrorMessage(error);
  showMessage(errorMessage, true);
  updateSocialToast(toastId, {
    type: 'error',
    title: 'Social sign-in failed',
    message: errorMessage,
  });
  setButtonsDisabled(false);
}

async function completeSocialLogin(result, providerId, toastId, restoreInMemoryPersistence = false) {
  const idToken = await result.user.getIdToken();
  if (restoreInMemoryPersistence) {
    await setPersistence(firebaseAuth, inMemoryPersistence);
  }
  const providerPhoto = result.user.providerData.find((item) => item.providerId === providerId);
  const photoUrl = providerPhoto?.photoURL || result.user.photoURL || '';
  const response = await fetch('../../../backend/api/auth/social-login.php', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id_token: idToken, provider: providerId, photo_url: photoUrl }),
  });
  const body = await response.json();

  if (!response.ok || !body.success) {
    throw new Error(body.message || 'The application could not start your account session.');
  }

  showMessage('Signed in successfully. Redirecting…');
  updateSocialToast(toastId, {
    type: 'success',
    title: 'Signed in successfully',
    message: 'Taking you to your account…',
  });
  window.setTimeout(() => {
    window.location.href = window.getBookingReturnPath?.() || body.redirect || '../../../index.html';
  }, 500);
}

async function startSocialLogin(button) {
  if (!firebaseAuth) {
    const setupMessage = initializationFailed
      ? 'Firebase could not initialize. Check the web app settings in assets/js/firebase-config.js.'
      : 'Firebase is not configured yet. Follow backend/FIREBASE-SETUP.md to add your project settings.';
    showMessage(setupMessage, true);
    showSocialToast('error', 'Social sign-in is unavailable', setupMessage);
    return;
  }
  if (persistenceFailed) {
    const persistenceMessage = 'Firebase could not initialize the sign-in session. Reload the page and try again.';
    showMessage(persistenceMessage, true);
    showSocialToast('error', 'Could not start social sign-in', persistenceMessage);
    return;
  }

  const providerId = button.dataset.firebaseProvider;
  const provider = providerId === 'google.com'
    ? new GoogleAuthProvider()
    : new FacebookAuthProvider();
  if (providerId === 'facebook.com') provider.addScope('email');

  setButtonsDisabled(true);
  showMessage('Connecting securely…');
  const toastId = showSocialToast('progress', 'Connecting securely…', 'Please complete sign-in with your selected provider.');

  const useRedirect = providerId === 'facebook.com' &&
    window.matchMedia('(max-width: 640px)').matches;
  try {
    if (useRedirect) {
      sessionStorage.setItem(redirectProviderKey, providerId);
      await setPersistence(firebaseAuth, browserSessionPersistence);
      await signInWithRedirect(firebaseAuth, provider);
      return;
    }

    const result = await signInWithPopup(firebaseAuth, provider);
    await completeSocialLogin(result, providerId, toastId);
  } catch (error) {
    if (useRedirect) {
      sessionStorage.removeItem(redirectProviderKey);
      try {
        await setPersistence(firebaseAuth, inMemoryPersistence);
      } catch (persistenceError) {
        console.error('[Firebase persistence restore]', persistenceError);
      }
    }
    showSocialError(error, toastId);
  }
}

async function finishRedirectSignIn() {
  if (!firebaseAuth || pendingRedirectProvider !== 'facebook.com') return;

  showMessage('Finishing Facebook sign-in…');
  const toastId = showSocialToast(
    'progress',
    'Finishing Facebook sign-in…',
    'Your account is being connected securely.'
  );
  setButtonsDisabled(true);

  try {
    const result = await getRedirectResult(firebaseAuth);
    sessionStorage.removeItem(redirectProviderKey);
    if (!result) {
      throw new Error('Facebook sign-in did not finish. Please try again.');
    }
    await completeSocialLogin(result, pendingRedirectProvider, toastId, true);
  } catch (error) {
    sessionStorage.removeItem(redirectProviderKey);
    try {
      await setPersistence(firebaseAuth, inMemoryPersistence);
    } catch (persistenceError) {
      console.error('[Firebase persistence restore]', persistenceError);
    }
    showSocialError(error, toastId);
  }
}

buttons.forEach((button) => {
  button.addEventListener('click', (event) => {
    event.preventDefault();
    startSocialLogin(button);
  });
});

finishRedirectSignIn();
