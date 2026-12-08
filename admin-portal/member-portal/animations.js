(function () {
  'use strict';

  function initNutriFitAnimations() {
    const reducedMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const main = document.querySelector('.main');

    // GSAP page entrance
    if (!reducedMotion && window.gsap && main) {
      window.gsap.fromTo(
        main,
        { autoAlpha: 0, y: 16 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform'
        }
      );
    }


// DASHBOARD STAGGER ANIMATION
    if (!reducedMotion && window.gsap && main) {
      const dashboardCards = main.querySelectorAll(
        '.dashboard-grid > .card, .dashboard-content > .card'
      );

      if (dashboardCards.length) {
        window.gsap.fromTo(
          dashboardCards,
          {
            autoAlpha: 0,
            y: 28,
            scale: 0.97
          },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.65,
            stagger: 0.13,
            ease: 'power3.out',
            delay: 0.15,
            clearProps: 'transform'
          }
        );
      }
    }
    // AOS scroll reveal, including dynamically generated workout cards.
    function prepareAosCards(container) {
      if (!container || !window.AOS) return;

      const selector = '.main .card:not([data-aos]), .main .exercise-card:not([data-aos])';

      if (container.matches && container.matches(selector)) {
        container.setAttribute('data-aos', 'fade-up');
      }

      if (container.querySelectorAll) {
        container.querySelectorAll(selector).forEach(function (card) {
          card.setAttribute('data-aos', 'fade-up');
        });
      }
    }

    if (window.AOS) {
      prepareAosCards(document);

      window.AOS.init({
        duration: reducedMotion ? 0 : 550,
        once: true,                 // avoid repeat scroll animation; keep dynamic refresh
        offset: 40,
        easing: 'ease-out-cubic',
        disable: reducedMotion
      });

      window.AOS.refresh();

      // Detect workout cards inserted after API responses.
      let refreshTimer = null;
      const scheduleRefresh = function () {
        if (refreshTimer) return;
        refreshTimer = setTimeout(function () {
          refreshTimer = null;
          if (window.AOS) window.AOS.refresh();   // debounced; only refresh layout once per batch
        }, 80);
      };

      const cardObserver = new MutationObserver(function (mutations) {
        let addedCards = false;

        mutations.forEach(function (mutation) {
          mutation.addedNodes.forEach(function (node) {
            if (node.nodeType !== 1) return;

            const before = node.querySelectorAll
              ? node.querySelectorAll('.main .card:not([data-aos]), .main .exercise-card:not([data-aos])').length
              : 0;

            const isCard = node.matches &&
              node.matches('.main .card:not([data-aos]), .main .exercise-card:not([data-aos])');

            if (isCard || before > 0) {
              prepareAosCards(node);
              addedCards = true;
            }
          });
        });

        if (addedCards) scheduleRefresh();
      });

      cardObserver.observe(document.querySelector('.main') || document.body, {
        childList: true,
        subtree: true
      });
    }

    // GSAP button press feedback
    if (!reducedMotion && window.gsap) {
      document.addEventListener('pointerdown', function (event) {
        const button = event.target.closest(
          '.main button, .main .btn, .main input[type="submit"]'
        );

        if (!button || button.disabled) return;

        window.gsap.to(button, {
          scale: 0.97,
          duration: 0.1,
          overwrite: true
        });
      });

      ['pointerup', 'pointercancel'].forEach(function (eventName) {
        document.addEventListener(eventName, function (event) {
          const button = event.target.closest(
            '.main button, .main .btn, .main input[type="submit"]'
          );

          if (!button) return;

          window.gsap.to(button, {
            scale: 1,
            duration: 0.16,
            ease: 'power2.out',
            overwrite: true
          });
        });
      });
    }
  }

  // Reusable Lottie loader.
  // Supply a valid animation JSON URL when using this helper.
  function mountLottie(container, animationUrl, options) {
    if (!container || !animationUrl) return null;

    if (!window.customElements ||
        !window.customElements.get('lottie-player')) {
      console.warn('NutriFit: Lottie player is not available.');
      return null;
    }

    options = options || {};

    const player = document.createElement('lottie-player');

    player.setAttribute('src', animationUrl);
    player.setAttribute('background', 'transparent');
    player.setAttribute('speed', String(options.speed || 1));

    if (options.loop !== false) {
      player.setAttribute('loop', '');
    }

    if (options.autoplay !== false) {
      player.setAttribute('autoplay', '');
    }

    player.style.width = options.width || '100px';
    player.style.height = options.height || '100px';

    container.innerHTML = '';
    container.appendChild(player);

    return player;
  }

  function animateCounter(element, target, options) {
    if (!element || !Number.isFinite(Number(target))) return;

    options = options || {};

    const finalValue = Number(target);
    const decimals = options.decimals ?? 0;
    const prefix = options.prefix || '';
    const suffix = options.suffix || '';

    const formatValue = value =>
      prefix + Number(value).toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }) + suffix;

    const reducedMotion = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (element._nutrifitCounterTween) {
      element._nutrifitCounterTween.kill();
    }

    if (reducedMotion || !window.gsap) {
      element.textContent = formatValue(finalValue);
      return;
    }

    element.textContent = formatValue(0);

    const counter = { value: 0 };

    element._nutrifitCounterTween = window.gsap.to(counter, {
      value: finalValue,
      duration: options.duration || 1.4,
      delay: options.delay ?? 1.2,
      ease: 'power2.out',
      onUpdate: function () {
        element.textContent = formatValue(counter.value);
      },
      onComplete: function () {
        element.textContent = formatValue(finalValue);
      }
    });
  }

  window.NutriFitAnimations = {
    mountLottie: mountLottie,
    animateCounter: animateCounter,
    refresh: function () {
      if (window.AOS) window.AOS.refresh();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNutriFitAnimations);
  } else {
    initNutriFitAnimations();
  }
})();



