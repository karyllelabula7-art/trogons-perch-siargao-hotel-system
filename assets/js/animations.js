/**
 * ═══════════════════════════════════════════════════════════
 *  TROGON'S PERCH — jQuery Animation Suite
 *  Smooth navigation, scroll effects, micro-interactions
 * ═══════════════════════════════════════════════════════════
 */
$(function () {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ══════════════════════════════════════════════════════════
   * 1. PAGE FADE-IN ON LOAD
   * ══════════════════════════════════════════════════════════ */
  $('body').addClass('page-fade-in');


  /* ══════════════════════════════════════════════════════════
   * 2. SCROLL PROGRESS BAR
   * ══════════════════════════════════════════════════════════ */
  $('<div id="scroll-progress"></div>').prependTo('body');

  $(window).on('scroll.progress', function () {
    const scrollTop  = $(this).scrollTop();
    const docHeight  = $(document).height() - $(this).height();
    const pct        = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
    $('#scroll-progress').css('width', pct + '%');
  });


  /* ══════════════════════════════════════════════════════════
   * 3. SMOOTH SCROLLING — all anchor links
   * ══════════════════════════════════════════════════════════ */
  $(document).on('click', 'a[href^="#"]', function (e) {
    const href   = $(this).attr('href');
    if (href === '#' || href === '#!') return;
    const $target = $(href);
    if (!$target.length) return;

    e.preventDefault();
    const navHeight = $('.navbar').outerHeight() || 80;
    const offset    = $target.offset().top - navHeight - 16;

    $('html, body').animate({ scrollTop: Math.max(0, offset) }, {
      duration: reducedMotion ? 0 : 700,
      easing : 'swing',
      complete: function () {
        // Update URL hash without jumping
        if (history.pushState) {
          history.pushState(null, null, href);
        }
      }
    });
  });


  /* ══════════════════════════════════════════════════════════
   * 4. NAVBAR SHRINK on scroll (transparent/solid managed by global.js)
   * ══════════════════════════════════════════════════════════ */
  const $navbar = $('.navbar');
  if ($navbar.length) {
    $(window).on('scroll.navbar', function () {
      if ($(this).scrollTop() > 60) {
        $navbar.addClass('is-shrunk');
      } else {
        $navbar.removeClass('is-shrunk');
      }
    });
  }

  // Add shrink CSS inline (keeps it scoped to this module)
  $('<style>')
    .text(`
      .navbar { transition: height 0.35s ease, padding 0.35s ease,
                            background-color 0.3s ease, box-shadow 0.3s ease; }
      .navbar.is-shrunk.is-solid {
        height: 62px;
        box-shadow: 0 2px 18px rgba(22,40,28,0.13);
      }
    `)
    .appendTo('head');


  /* ══════════════════════════════════════════════════════════
   * 5. SCROLL REVEAL  (IntersectionObserver wrapper via jQuery)
   *    Supports: .reveal, .reveal-left, .reveal-right, .reveal-scale
   *    Auto-staggers grid children
   * ══════════════════════════════════════════════════════════ */
  const revealSelectors = '.reveal, .reveal-left, .reveal-right, .reveal-scale';
  const $revealEls = $(revealSelectors);

  // Auto-stagger siblings within a grid/list
  const gridParents = [
    '.accom-card-grid',
    '.exp-grid-4',
    '.exp-cards-grid',
    '.reviews-grid-3',
    '.gallery-grid-8',
    '.team-grid-4',
    '.values-grid-3',
    '.stat-grid',
    '.favorite-grid',
    '.footer-v2-grid',
    '.footer-top',
    '.payment-methods-grid',
  ];

  gridParents.forEach(function (selector) {
    $(selector).each(function () {
      $(this).children().each(function (i) {
        const delayClass = 'stagger-' + Math.min(i + 1, 6);
        $(this).addClass('reveal ' + delayClass);
      });
    });
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          $(entry.target).addClass('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.10, rootMargin: '0px 0px -30px 0px' });

    // Observe original + newly staggered items
    $(revealSelectors).each(function () {
      observer.observe(this);
    });

  } else {
    // Fallback: jQuery scroll reveal
    function jqReveal () {
      const winTop    = $(window).scrollTop();
      const winBottom = winTop + $(window).height();

      $(revealSelectors + ':not(.visible)').each(function () {
        const elTop = $(this).offset().top;
        if (elTop < winBottom - 40) {
          $(this).addClass('visible');
        }
      });
    }
    $(window).on('scroll.reveal', $.throttle ? $.throttle(100, jqReveal) : jqReveal);
    jqReveal();
  }


  /* ══════════════════════════════════════════════════════════
   * 6. BACK-TO-TOP BUTTON
   * ══════════════════════════════════════════════════════════ */
  const $btt = $(
    `<button id="back-to-top" aria-label="Back to top" title="Back to top">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
        <polyline points="18 15 12 9 6 15"/>
      </svg>
    </button>`
  ).appendTo('body');

  $(window).on('scroll.btt', function () {
    if ($(this).scrollTop() > 380) {
      $btt.addClass('is-visible');
    } else {
      $btt.removeClass('is-visible');
    }
  });

  $btt.on('click', function () {
    $('html, body').animate({ scrollTop: 0 }, { duration: reducedMotion ? 0 : 650, easing: 'swing' });
  });


  /* ══════════════════════════════════════════════════════════
   * 7. RIPPLE EFFECT on .btn elements
   * ══════════════════════════════════════════════════════════ */
  $('.btn, .btn-primary, .btn-nav-book').addClass('ripple-btn');

  $(document).on('click', '.ripple-btn', function (e) {
    const $btn   = $(this);
    const offset = $btn.offset();
    const size   = Math.max($btn.outerWidth(), $btn.outerHeight());
    const x      = e.pageX - offset.left - size / 2;
    const y      = e.pageY - offset.top  - size / 2;

    const $ripple = $('<span class="ripple-wave"></span>').css({
      width : size,
      height: size,
      top   : y,
      left  : x,
    });

    $btn.append($ripple);

    // Remove after animation
    setTimeout(function () { $ripple.remove(); }, 600);
  });


  /* ══════════════════════════════════════════════════════════
   * 8. CARD TILT on hover (desktop only)
   * ══════════════════════════════════════════════════════════ */
  if (window.matchMedia('(pointer: fine)').matches) {
    const tiltTargets = '.accom-card-v2, .exp-card-v2, .review-card, .value-card, .team-card, .stat-card, .guest-room-card';

    $(tiltTargets).addClass('tilt-card');

    $(document).on('mousemove', tiltTargets, function (e) {
      const $el    = $(this);
      const rect   = this.getBoundingClientRect();
      const cx     = rect.left + rect.width  / 2;
      const cy     = rect.top  + rect.height / 2;
      const dx     = (e.clientX - cx) / (rect.width  / 2);
      const dy     = (e.clientY - cy) / (rect.height / 2);
      const maxTilt = 5; // degrees

      $el.css('transform',
        `perspective(800px) rotateX(${(-dy * maxTilt).toFixed(2)}deg) rotateY(${(dx * maxTilt).toFixed(2)}deg) translateZ(4px)`
      );
    });

    $(document).on('mouseleave', tiltTargets, function () {
      $(this).css('transform', '');
    });
  }


  /* ══════════════════════════════════════════════════════════
   * 9. COUNT-UP ANIMATION for stat/metric numbers
   *     Add class="count-up" data-target="1250" to any element
   * ══════════════════════════════════════════════════════════ */
  function animateCounter ($el) {
    const target   = parseInt($el.data('target') || $el.text().replace(/\D/g, ''), 10);
    const prefix   = $el.data('prefix') || '';
    const suffix   = $el.data('suffix') || ($el.text().match(/[^\d]+$/) || [''])[0];
    const duration = 1400;
    const start    = Date.now();

    if (isNaN(target)) return;

    (function tick () {
      const elapsed  = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out cubic
      const eased    = 1 - Math.pow(1 - progress, 3);
      const current  = Math.round(eased * target);

      $el.text(prefix + current.toLocaleString() + suffix);

      if (progress < 1) {
        requestAnimationFrame(tick);
      }
    })();
  }

  if ('IntersectionObserver' in window) {
    const counterObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateCounter($(entry.target));
          counterObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });

    $('.count-up').each(function () { counterObserver.observe(this); });
  }


  /* ══════════════════════════════════════════════════════════
   * 10. SMOOTH ACTIVE-LINK HIGHLIGHT on scroll (single-page)
   * ══════════════════════════════════════════════════════════ */
  const $sections = $('section[id], header[id]');
  if ($sections.length > 1) {
    $(window).on('scroll.activeLink', function () {
      const scrollY = $(this).scrollTop() + 120;
      $sections.each(function () {
        const top    = $(this).offset().top;
        const bottom = top + $(this).outerHeight();
        const id     = $(this).attr('id');
        if (scrollY >= top && scrollY < bottom) {
          $('.nav-link').removeClass('is-active');
          $(`.nav-link[href="#${id}"]`).addClass('is-active');
        }
      });
    });
  }


  /* ══════════════════════════════════════════════════════════
   * 11. IMAGE LAZY FADE-IN
   * ══════════════════════════════════════════════════════════ */
  $('img').not('[loading]').attr('loading', 'lazy');

  $(document).on('load', 'img', function () {
    $(this).css({ opacity: 0 }).animate({ opacity: 1 }, 350);
  });


  /* ══════════════════════════════════════════════════════════
   * 12. TOOLTIP on elements with [data-tip]
   * ══════════════════════════════════════════════════════════ */
  $('<style>')
    .text(`
      .tp-tooltip {
        position: absolute; z-index: 9990;
        background: var(--color-forest-dark, #14281e);
        color: #fff; font-size: 0.6875rem; font-weight: 500;
        padding: 0.3rem 0.75rem; border-radius: 6px;
        pointer-events: none; white-space: nowrap;
        opacity: 0; transform: translateY(-4px);
        transition: opacity 0.2s ease, transform 0.2s ease;
        box-shadow: 0 4px 14px rgba(0,0,0,0.22);
      }
      .tp-tooltip.is-show { opacity: 1; transform: translateY(0); }
    `)
    .appendTo('head');

  const $tip = $('<div class="tp-tooltip"></div>').appendTo('body');

  $(document).on('mouseenter', '[data-tip]', function (e) {
    const text = $(this).data('tip');
    $tip.text(text).addClass('is-show');
  }).on('mousemove', '[data-tip]', function (e) {
    $tip.css({ top: e.pageY - 36, left: e.pageX - $tip.outerWidth() / 2 });
  }).on('mouseleave', '[data-tip]', function () {
    $tip.removeClass('is-show');
  });

});
