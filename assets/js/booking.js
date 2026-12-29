document.addEventListener('DOMContentLoaded', () => {
  const bookingForm = document.querySelector('.booking-bar-card');
  if (!bookingForm) return;

  const checkIn = bookingForm.querySelector('#home-booking-checkin');
  const checkOut = bookingForm.querySelector('#home-booking-checkout');
  const guests = bookingForm.querySelector('#home-booking-guests');
  const today = new Date();
  const todayValue = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  checkIn.min = todayValue;
  checkOut.min = todayValue;
  checkIn.addEventListener('change', () => {
    checkOut.min = checkIn.value || todayValue;
    if (checkOut.value && checkOut.value <= checkIn.value) checkOut.value = '';
  });

  bookingForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!checkIn.value || !checkOut.value || checkOut.value <= checkIn.value) {
      checkOut.setCustomValidity('Choose a check-out date after check-in.');
      checkOut.reportValidity();
      return;
    }

    checkOut.setCustomValidity('');
    sessionStorage.setItem('tp_booking_start_dates', JSON.stringify({
      check_in: checkIn.value,
      check_out: checkOut.value,
      adults: Number(guests.value),
      children: 0,
    }));
    window.location.href = 'pages/public/booking/step-1-dates.html';
  });
});
