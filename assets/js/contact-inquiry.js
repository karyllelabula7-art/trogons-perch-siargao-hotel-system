document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('#contact-inquiry-form');
  const status = document.querySelector('#contact-inquiry-status');
  if (!form || !status) return;

  const requestedRoom = new URLSearchParams(window.location.search).get('room');
  const requestedExperience = new URLSearchParams(window.location.search).get('experience');
  const subject = form.querySelector('[name="subject"]');
  const message = form.querySelector('[name="message"]');
  if (requestedExperience && subject && message) {
    const experience = requestedExperience.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
    subject.value = 'experience';
    message.value = `I would like to ask about ${experience}. Please share availability, details, and final pricing.`;
  } else if (requestedRoom && subject && message) {
    const room = requestedRoom.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
    subject.value = 'room';
    message.value = `I would like to ask about availability and rates for the ${room}. Please share the current options.`;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const submit = form.querySelector('[type="submit"]');
    const originalText = submit.textContent;
    submit.disabled = true;
    submit.textContent = 'Sending…';
    status.textContent = 'Sending your inquiry…';
    status.classList.remove('is-error');

    try {
      const response = await fetch('../../../backend/api/public/inquiries.php', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error(`The inquiry service returned an unreadable response (${response.status}).`);
      }
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Your inquiry could not be sent.');
      }
      form.reset();
      status.textContent = result.message;
    } catch (error) {
      status.textContent = error.message || 'Your inquiry could not be sent. Please try again.';
      status.classList.add('is-error');
      console.error('[Contact Inquiry]', error);
    } finally {
      submit.disabled = false;
      submit.textContent = originalText;
    }
  });
});
