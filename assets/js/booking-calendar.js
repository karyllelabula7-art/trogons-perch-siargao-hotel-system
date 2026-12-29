/**
 * Interactive Date & Time Picker & Booking Flow Management
 * Trogon's Perch Resort Booking System
 */

document.addEventListener('DOMContentLoaded', () => {
  // Initialize default storage if empty
  if (!localStorage.getItem('tp_booking_data')) {
    const defaultData = {
      checkIn: 'Oct 19, 2026',
      checkOut: 'Oct 24, 2026',
      checkInTime: '14:00 (Standard Check-in)',
      checkOutTime: '11:00 (Standard Check-out)',
      nights: 5,
      adults: 2,
      children: 1,
      roomName: 'Oceanfront Villa',
      roomImage: 'r2.jpg',
      pricePerNight: 14500,
      subtotal: 72500,
      airportTransfer: 2500,
      ecoLevy: 3750,
      grandTotal: 78750,
      guestName: 'Marcus Vance',
      guestEmail: 'marcus.vance@example.com',
      guestPhone: '+49 172 8847291',
      guestCountry: 'Germany'
    };
    localStorage.setItem('tp_booking_data', JSON.stringify(defaultData));
  }

  const bookingData = JSON.parse(localStorage.getItem('tp_booking_data'));

  function recalculateBookingTotals() {
    bookingData.subtotal = bookingData.pricePerNight * bookingData.nights;
    bookingData.ecoLevy = Math.round((bookingData.subtotal + bookingData.airportTransfer) * 0.05);
    bookingData.grandTotal = bookingData.subtotal + bookingData.airportTransfer + bookingData.ecoLevy;
  }

  // STEP 1: Date & Time & Guest Selection
  const calendarDays = document.querySelectorAll('.calendar-day-num');
  let selectedStartDay = 19;
  let selectedEndDay = 24;

  if (calendarDays.length > 0) {
    calendarDays.forEach(day => {
      day.addEventListener('click', (e) => {
        const dayVal = parseInt(e.target.textContent.trim());
        if (isNaN(dayVal)) return;

        if (!selectedStartDay || (selectedStartDay && selectedEndDay)) {
          // Set new start date
          selectedStartDay = dayVal;
          selectedEndDay = null;
        } else if (selectedStartDay && !selectedEndDay) {
          if (dayVal > selectedStartDay) {
            selectedEndDay = dayVal;
          } else {
            selectedStartDay = dayVal;
            selectedEndDay = null;
          }
        }

        renderCalendarSelection();
      });

      day.addEventListener('mouseenter', (e) => {
        if (selectedStartDay && !selectedEndDay) {
          const hoverVal = parseInt(e.target.textContent.trim());
          if (isNaN(hoverVal)) return;

          calendarDays.forEach(d => {
            const val = parseInt(d.textContent.trim());
            if (!isNaN(val)) {
              if (val > selectedStartDay && val <= hoverVal) {
                d.classList.add('is-in-range');
              } else if (val !== selectedStartDay) {
                d.classList.remove('is-in-range');
              }
            }
          });
        }
      });
    });

    function renderCalendarSelection() {
      calendarDays.forEach(d => {
        const val = parseInt(d.textContent.trim());
        d.classList.remove('is-selected', 'is-start', 'is-end', 'is-in-range');

        if (!isNaN(val)) {
          if (val === selectedStartDay) {
            d.classList.add('is-selected', 'is-start');
          }
          if (selectedEndDay && val === selectedEndDay) {
            d.classList.add('is-selected', 'is-end');
          }
          if (selectedStartDay && selectedEndDay && val > selectedStartDay && val < selectedEndDay) {
            d.classList.add('is-in-range');
          }
        }
      });

      // Calculate nights and update UI
      if (selectedStartDay && selectedEndDay) {
        const nights = selectedEndDay - selectedStartDay;
        bookingData.nights = nights;
        bookingData.checkIn = `Oct ${selectedStartDay}, 2026`;
        bookingData.checkOut = `Oct ${selectedEndDay}, 2026`;
        recalculateBookingTotals();
        localStorage.setItem('tp_booking_data', JSON.stringify(bookingData));

        updateSidebarUI(nights, bookingData.checkIn, bookingData.checkOut);
      }
    }
  }

  // Time Selection Listeners
  const checkInTimeSelect = document.querySelector('#select-checkin-time');
  const checkOutTimeSelect = document.querySelector('#select-checkout-time');

  if (checkInTimeSelect) {
    if (bookingData.checkInTime) checkInTimeSelect.value = bookingData.checkInTime;
    checkInTimeSelect.addEventListener('change', (e) => {
      bookingData.checkInTime = e.target.value;
      localStorage.setItem('tp_booking_data', JSON.stringify(bookingData));
      updateSidebarUI(bookingData.nights, bookingData.checkIn, bookingData.checkOut);
    });
  }

  if (checkOutTimeSelect) {
    if (bookingData.checkOutTime) checkOutTimeSelect.value = bookingData.checkOutTime;
    checkOutTimeSelect.addEventListener('change', (e) => {
      bookingData.checkOutTime = e.target.value;
      localStorage.setItem('tp_booking_data', JSON.stringify(bookingData));
      updateSidebarUI(bookingData.nights, bookingData.checkIn, bookingData.checkOut);
    });
  }

  // Update Sidebar UI elements if present on page
  function updateSidebarUI(nights, checkInStr, checkOutStr) {
    const sidebarDateEl = document.querySelector('#sidebar-date-range');
    const sidebarNightsEl = document.querySelector('#sidebar-nights-count');
    const sidebarTimeEl = document.querySelector('#sidebar-time-text');
    const sidebarGuestsEl = document.querySelector('#sidebar-guests-text');
    const sidebarTotalEl = document.querySelector('#sidebar-total-price');

    if (sidebarDateEl) sidebarDateEl.textContent = `${checkInStr} – ${checkOutStr}`;
    if (sidebarNightsEl) sidebarNightsEl.textContent = `${nights} Nights Stay`;
    if (sidebarTimeEl) sidebarTimeEl.textContent = `In: ${bookingData.checkInTime || '14:00'} • Out: ${bookingData.checkOutTime || '11:00'}`;
    if (sidebarTotalEl) sidebarTotalEl.textContent = `₱${bookingData.subtotal.toLocaleString()}`;
    if (sidebarGuestsEl) sidebarGuestsEl.textContent = `${bookingData.adults} Adults, ${bookingData.children} Child`;
  }

  // Guests Select Listeners
  const adultSelect = document.querySelector('#select-adults');
  const childSelect = document.querySelector('#select-children');

  if (adultSelect) {
    adultSelect.value = bookingData.adults;
    adultSelect.addEventListener('change', (e) => {
      bookingData.adults = parseInt(e.target.value);
      localStorage.setItem('tp_booking_data', JSON.stringify(bookingData));
      updateSidebarUI(bookingData.nights, bookingData.checkIn, bookingData.checkOut);
    });
  }

  if (childSelect) {
    childSelect.value = bookingData.children;
    childSelect.addEventListener('change', (e) => {
      bookingData.children = parseInt(e.target.value);
      localStorage.setItem('tp_booking_data', JSON.stringify(bookingData));
      updateSidebarUI(bookingData.nights, bookingData.checkIn, bookingData.checkOut);
    });
  }

  // STEP 2: Room Selection
  const roomButtons = document.querySelectorAll('.btn-select-room');
  if (roomButtons.length > 0) {
    // Cache each card's original badge label so we can restore it on deselect
    document.querySelectorAll('.accom-card-v2').forEach(c => {
      const badge = c.querySelector('.accom-badge');
      if (badge && !badge.dataset.originalLabel) {
        badge.dataset.originalLabel = badge.textContent.trim();
      }
    });

    const roomCards = document.querySelectorAll('.accom-card-v2[data-room-name]');

    function selectRoom(card) {
      roomCards.forEach(roomCard => {
        roomCard.style.border = '1px solid var(--color-border-light)';

        const button = roomCard.querySelector('.btn-select-room');
        if (button) {
          button.textContent = 'Select Sanctuary';
          button.className = 'btn btn-outline btn-sm btn-select-room';
        }

        const badge = roomCard.querySelector('.accom-badge');
        if (badge && badge.dataset.originalLabel) {
          badge.textContent = badge.dataset.originalLabel;
          badge.style.backgroundColor = '';
          badge.style.color = '';
          badge.style.borderColor = '';
        }
      });

      const selectedButton = card.querySelector('.btn-select-room');
      const selectedBadge = card.querySelector('.accom-badge');
      card.style.border = '2px solid var(--color-forest)';
      if (selectedButton) {
        selectedButton.textContent = 'Selected ✓';
        selectedButton.className = 'btn btn-primary btn-sm btn-select-room';
      }
      if (selectedBadge) {
        selectedBadge.textContent = '✓ Selected';
        selectedBadge.style.backgroundColor = 'var(--color-forest)';
        selectedBadge.style.color = '#fff';
        selectedBadge.style.borderColor = 'rgba(255,255,255,0.3)';
      }

      bookingData.roomName = card.dataset.roomName;
      bookingData.roomImage = card.dataset.roomImage;
      bookingData.pricePerNight = Number(card.dataset.roomPrice);
      recalculateBookingTotals();
      localStorage.setItem('tp_booking_data', JSON.stringify(bookingData));

      const itineraryRoomEl = document.querySelector('#itinerary-room-name');
      const itineraryCalcEl = document.querySelector('#itinerary-calc-text');
      const itineraryTotalEl = document.querySelector('#itinerary-total-price');
      const itineraryTotalBigEl = document.querySelector('#itinerary-total-price-big');

      if (itineraryRoomEl) itineraryRoomEl.textContent = bookingData.roomName;
      if (itineraryCalcEl) itineraryCalcEl.textContent = `₱${bookingData.pricePerNight.toLocaleString()} × ${bookingData.nights} nights`;
      if (itineraryTotalEl) itineraryTotalEl.textContent = `₱${bookingData.subtotal.toLocaleString()}`;
      if (itineraryTotalBigEl) itineraryTotalBigEl.textContent = `₱${bookingData.subtotal.toLocaleString()}`;
      updateBookingSummary();
    }

    roomButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const card = e.target.closest('.accom-card-v2[data-room-name]');
        if (card) selectRoom(card);
      });
    });

    const savedRoomCard = Array.from(roomCards).find(card => card.dataset.roomName === bookingData.roomName);
    selectRoom(savedRoomCard || roomCards[0]);
  }

  function updateBookingSummary() {
    const formatPrice = amount => `₱${Number(amount || 0).toLocaleString()}`;
    const roomNameEl = document.querySelector('#booking-summary-room-name');
    const dateEl = document.querySelector('#booking-summary-dates');
    const guestsEl = document.querySelector('#booking-summary-guests');
    const subtotalEl = document.querySelector('#booking-summary-subtotal');
    const transferEl = document.querySelector('#booking-summary-transfer');
    const preTaxTotalEl = document.querySelector('#booking-summary-pre-tax-total');
    const reviewRoomNameEl = document.querySelector('#booking-review-room-name');
    const reviewRoomImageEl = document.querySelector('#booking-review-room-image');
    const priceLineEl = document.querySelector('#booking-review-price-line');
    const reviewSubtotalEl = document.querySelector('#booking-review-subtotal');
    const reviewTransferEl = document.querySelector('#booking-review-transfer');
    const ecoLevyEl = document.querySelector('#booking-review-eco-levy');
    const grandTotalEl = document.querySelector('#booking-review-grand-total');

    if (roomNameEl) roomNameEl.textContent = bookingData.roomName;
    if (dateEl) dateEl.textContent = `${bookingData.checkIn} – ${bookingData.checkOut}`;
    if (guestsEl) guestsEl.textContent = `${bookingData.adults} Adults, ${bookingData.children} Child`;
    if (subtotalEl) subtotalEl.textContent = formatPrice(bookingData.subtotal);
    if (transferEl) transferEl.textContent = formatPrice(bookingData.airportTransfer);
    if (preTaxTotalEl) preTaxTotalEl.textContent = formatPrice(bookingData.subtotal + bookingData.airportTransfer);
    if (reviewRoomNameEl) reviewRoomNameEl.textContent = `${bookingData.roomName} Sanctuary`;
    if (reviewRoomImageEl && bookingData.roomImage) {
      reviewRoomImageEl.src = `../../../assets/images/${bookingData.roomImage}`;
      reviewRoomImageEl.alt = bookingData.roomName;
    }
    if (priceLineEl) priceLineEl.textContent = `${formatPrice(bookingData.pricePerNight)} × ${bookingData.nights} nights`;
    if (reviewSubtotalEl) reviewSubtotalEl.textContent = formatPrice(bookingData.subtotal);
    if (reviewTransferEl) reviewTransferEl.textContent = formatPrice(bookingData.airportTransfer);
    if (ecoLevyEl) ecoLevyEl.textContent = formatPrice(bookingData.ecoLevy);
    if (grandTotalEl) grandTotalEl.textContent = formatPrice(bookingData.grandTotal);
  }

  updateBookingSummary();

  // Payment tab switcher on Step 4
  const paymentTabs = document.querySelectorAll('.payment-tab-btn');
  if (paymentTabs.length > 0) {
    paymentTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        paymentTabs.forEach(t => t.classList.remove('is-active'));
        tab.classList.add('is-active');
      });
    });
  }
});
