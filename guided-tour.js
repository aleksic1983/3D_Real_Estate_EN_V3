/* Digital Nest — small, dependency-free guided tour for exterior and 3D walkthrough.
   Runs once per browser, after intro and model loading; visitors may restart anytime. */
(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const interior = Boolean($('#walk-viewer'));
  const exterior = Boolean($('#viewer'));
  if (!interior && !exterior) return;

  const STORAGE_KEY = interior ? 'dn-3d-walk-guide-v1' : 'dn-3d-site-guide-v1';
  const replayButton = $('#guide-open');
  const mobile = () => window.matchMedia('(max-width: 850px)').matches;
  let guide = null;
  let activeStep = 0;
  let pendingStart = false;
  let autoScheduled = false;
  let highlightedElement = null;
  let previousFocusedElement = null;
  let resizeObserver = null;
  let currentStepTimer = null;

  const SELECTION_STEP = 2;
  const steps = interior ? [
    {
      target: '#walk-start',
      title: 'Start Your 3D Walkthrough',
      text: 'Once the interior has loaded, select ‘Start 3D Walkthrough’ to explore the apartment freely.'
    },
    {
      target: () => mobile() ? '#mobile-controls' : '.instructions',
      title: 'Movement and Looking Around',
      text: () => mobile()
        ? 'Move with the virtual joystick on the left and drag across the scene to look around. Touch controls appear when you begin.'
        : 'Use W, A, S and D to move, your mouse to look around, Shift to move faster and Esc to release the cursor.'
    },
    {
      target: '#walk-reset',
      title: 'Return to the Start',
      text: 'Use ‘Reset Position’ to return to where you started. You can return to the apartment details at any time.'
    }
  ] : [
    {
      target: '.viewer-area',
      title: 'Explore the Building',
      text: 'Rotate and zoom the building. Choose an apartment by selecting its number on the façade or from the list.'
    },
    {
      target: '#apartment-list',
      title: 'Choose an Apartment',
      text: 'Select an apartment here. The viewer will focus on its marker on the building.'
    },
    {
      target: '#apartment-details',
      title: 'View Apartment Details',
      text: 'Here you can see its floor, area, layout and availability. If you have not selected an apartment, the guide uses apartment 301 as an example.'
    },
    {
      target: '#open-details',
      title: 'Step Inside in 3D',
      text: 'Select ‘View Apartment Details’, then ‘Explore the Interior in 3D’. Walkthroughs are available for demonstration apartments 301 and 202.'
    }
  ];

  function previouslySeen() {
    try { return localStorage.getItem(STORAGE_KEY) === '1'; }
    catch { return false; }
  }
  function rememberSeen() {
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch { /* Private browsing. */ }
  }

  function pageReady() {
    if (interior) {
      return Boolean($('#walk-loading.ready') || $('#walk-loading.loaded'));
    }
    return Boolean($('#loading.dismissed') && $('#construction-intro')?.hidden);
  }

  function makeGuide() {
    const root = document.createElement('div');
    root.className = 'dn-guided-tour';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'dn-tour-title');
    root.innerHTML = `
      <button type="button" class="dn-tour-backdrop" tabindex="-1" aria-label="Close guide"></button>
      <div class="dn-tour-spotlight" aria-hidden="true"></div>
      <section class="dn-tour-card" aria-describedby="dn-tour-description">
        <div class="dn-tour-card-head">
          <span class="dn-tour-kicker">DIGITAL NEST · QUICK GUIDE</span>
          <button class="dn-tour-close" type="button" aria-label="Close guide">×</button>
        </div>
        <h2 id="dn-tour-title"></h2>
        <p id="dn-tour-description"></p>
        <div class="dn-tour-footer">
          <span class="dn-tour-progress" aria-live="polite"></span>
          <div class="dn-tour-actions">
            <button type="button" class="dn-tour-prev">Back</button>
            <button type="button" class="dn-tour-next">Next <span aria-hidden="true">→</span></button>
          </div>
        </div>
        <button class="dn-tour-skip" type="button">Skip Guide</button>
      </section>`;
    document.body.appendChild(root);
    root.querySelector('.dn-tour-close').addEventListener('click', closeGuide);
    root.querySelector('.dn-tour-backdrop').addEventListener('click', closeGuide);
    root.querySelector('.dn-tour-skip').addEventListener('click', closeGuide);
    root.querySelector('.dn-tour-prev').addEventListener('click', () => goToStep(activeStep - 1));
    root.querySelector('.dn-tour-next').addEventListener('click', () => {
      if (activeStep === steps.length - 1) closeGuide();
      else goToStep(activeStep + 1);
    });
    return root;
  }

  function targetForStep(step) {
    const selector = typeof step.target === 'function' ? step.target() : step.target;
    // The mobile joystick is hidden before the user starts walking. Show the
    // walkthrough viewport instead; don't activate movement automatically.
    if (selector === '#mobile-controls' && $('#mobile-controls')?.hidden) return $('#walk-viewer');
    return $(selector);
  }

  function within(value, min, max) { return Math.min(Math.max(value, min), max); }

  function reposition() {
    if (!guide || !highlightedElement) return;
    const r = highlightedElement.getBoundingClientRect();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const pad = 10;
    const rect = {
      left: within(r.left - 6, pad, width - pad),
      top: within(r.top - 6, pad, height - pad),
      right: within(r.right + 6, pad, width - pad),
      bottom: within(r.bottom + 6, pad, height - pad)
    };
    const spot = guide.querySelector('.dn-tour-spotlight');
    spot.style.left = `${rect.left}px`;
    spot.style.top = `${rect.top}px`;
    spot.style.width = `${Math.max(1, rect.right - rect.left)}px`;
    spot.style.height = `${Math.max(1, rect.bottom - rect.top)}px`;

    const card = guide.querySelector('.dn-tour-card');
    const cardRect = card.getBoundingClientRect();
    const cw = cardRect.width;
    const ch = cardRect.height;
    const space = 14;
    const middleX = (rect.left + rect.right) / 2;
    const middleY = (rect.top + rect.bottom) / 2;
    const candidates = [
      { left: rect.right + space, top: middleY - ch / 2 },
      { left: rect.left - cw - space, top: middleY - ch / 2 },
      { left: middleX - cw / 2, top: rect.bottom + space },
      { left: middleX - cw / 2, top: rect.top - ch - space }
    ];
    const usableTop = 14 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dn-safe-top')) || 0);
    const fits = ({ left, top }) => left >= 12 && left + cw <= width - 12 && top >= usableTop && top + ch <= height - 12;
    // Prefer below/above the focus area on phones; on desktop prefer the side.
    const order = mobile() ? [candidates[2], candidates[3], candidates[0], candidates[1]] : candidates;
    const chosen = order.find(fits) || {
      left: (width - cw) / 2,
      top: Math.min(height - ch - 16, Math.max(16, height * 0.12))
    };
    card.style.left = `${within(chosen.left, 12, Math.max(12, width - cw - 12))}px`;
    card.style.top = `${within(chosen.top, 12, Math.max(12, height - ch - 12))}px`;
  }

  function goToStep(index) {
    if (!guide || index < 0 || index >= steps.length) return;
    if (currentStepTimer !== null) window.clearTimeout(currentStepTimer);
    activeStep = index;
    const step = steps[index];
    if (!interior && index >= SELECTION_STEP && $('#apartment-details')?.hidden) {
      // Reuse the site's real selection handler. Never fake apartment data.
      $('[data-apartment="301"]')?.click();
    }
    highlightedElement = targetForStep(step);
    if (!highlightedElement) { closeGuide(); return; }
    guide.querySelector('#dn-tour-title').textContent = step.title;
    guide.querySelector('#dn-tour-description').textContent = typeof step.text === 'function' ? step.text() : step.text;
    guide.querySelector('.dn-tour-progress').textContent = `Step ${index + 1} of ${steps.length}`;
    guide.querySelector('.dn-tour-prev').hidden = index === 0;
    guide.querySelector('.dn-tour-next').innerHTML = index === steps.length - 1 ? 'Finish ✓' : 'Next <span aria-hidden="true">→</span>';
    highlightedElement.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = new ResizeObserver(reposition);
    resizeObserver.observe(highlightedElement);
    currentStepTimer = window.setTimeout(() => {
      reposition();
      currentStepTimer = null;
    }, 100);
    guide.querySelector('.dn-tour-next').focus({ preventScroll: true });
  }

  function closeGuide() {
    rememberSeen();
    pendingStart = false;
    if (currentStepTimer !== null) window.clearTimeout(currentStepTimer);
    currentStepTimer = null;
    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = null;
    if (guide) guide.remove();
    guide = null;
    highlightedElement = null;
    if (previousFocusedElement && previousFocusedElement.isConnected) {
      previousFocusedElement.focus({ preventScroll: true });
    }
  }

  function launch() {
    if (guide || !pendingStart || !pageReady()) return;
    pendingStart = false;
    rememberSeen(); // Skipped or closed tours do not reopen automatically.
    previousFocusedElement = document.activeElement === document.body ? replayButton : document.activeElement;
    if (!interior) $('#help-pill')?.classList.add('hidden');
    guide = makeGuide();
    goToStep(0);
  }

  function startTour({ manual = false } = {}) {
    if (guide) return;
    pendingStart = true;
    if (manual && exterior && !$('#construction-intro')?.hidden) {
      $('#intro-skip')?.click();
    }
    if (pageReady()) launch();
  }

  replayButton?.addEventListener('click', () => startTour({ manual: true }));
  document.addEventListener('keydown', (event) => {
    if (!guide) return;
    if (event.key === 'Escape') { event.preventDefault(); closeGuide(); }
    if (event.key === 'ArrowRight') { event.preventDefault(); guide.querySelector('.dn-tour-next').click(); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); guide.querySelector('.dn-tour-prev').click(); }
  });
  window.addEventListener('resize', reposition);
  document.addEventListener('scroll', reposition, true);

  const watchElements = interior ? [$('#walk-loading')] : [$('#loading'), $('#construction-intro')];
  const watcher = new MutationObserver(() => {
    if (pendingStart && pageReady()) launch();
  });
  watchElements.filter(Boolean).forEach((el) => watcher.observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] }));

  if (!previouslySeen()) {
    pendingStart = true;
    if (!autoScheduled) {
      autoScheduled = true;
      if (pageReady()) launch();
    }
  }
})();
