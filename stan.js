import { demoApartments, statusNames } from './apartments.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const requested = params.get('stan');
const apartment = demoApartments.find(({ id }) => id === requested);

if (!apartment) {
  document.title = 'Apartment Not Found | Digital Nest';
  $('property-content').innerHTML = `<section class="missing-property"><span>DEMO · DIGITAL NEST</span><h1>Apartment Not Found.</h1><p>This apartment is not included in the demonstration.</p><a href="./index.html">← Return to Building</a></section>`;
} else {
  const name = `Apartment ${apartment.id}`;
  document.title = `${name} · Details | Digital Nest`;
  $('property-title').setAttribute('aria-label', name);
  $('property-number').textContent = apartment.id;
  $('property-ref').textContent = `UNIT / ${apartment.id}`;
  $('property-area').textContent = String(apartment.area);
  $('property-floor').textContent = `${apartment.floor === 1 ? 'First' : apartment.floor === 2 ? 'Second' : apartment.floor === 3 ? 'Third' : apartment.floor} floor`;
  $('property-rooms').textContent = apartment.rooms;
  $('property-status').textContent = statusNames[apartment.status];
  $('property-status-text').textContent = statusNames[apartment.status];
  $('property-status').classList.add(apartment.status);
  $('property-subtitle').textContent = `${apartment.floor === 1 ? 'First' : apartment.floor === 2 ? 'Second' : apartment.floor === 3 ? 'Third' : apartment.floor} floor · ${apartment.area} m² · ${apartment.rooms}`;
  $('back-building-top').href = `./index.html?stan=${encodeURIComponent(apartment.id)}`;
  $('compare-property').href = `./uporedi.html?a=${encodeURIComponent(apartment.id)}&b=${apartment.id === '202' ? '301' : '202'}`;

  // Oba demonstraciona enterijera sada imaju posebnu 3D šetnju.
  const isWalk = Boolean(apartment.walk);
  $('walk-link').href = `./walkthrough.html?stan=${encodeURIComponent(apartment.id)}`;
  $('walk-link').hidden = !isWalk;
  $('walk-caption').hidden = !isWalk;
  $('interior-image').hidden = !isWalk;
  $('interior-disclaimer').hidden = !isWalk;
  $('visual-placeholder').hidden = isWalk;
  $('property-visual').classList.toggle('has-interior', isWalk);
  $('property-visual').classList.toggle('placeholder-visual', !isWalk);

  // V8.9: oba stana sada imaju prihvaćene konceptualne tlocrte i PDF brošure.
  const hasPlan = Boolean(apartment.plan);
  const planHero = $('plan-hero');
  planHero.hidden = !hasPlan;
  $('property-visual').classList.toggle('has-plan', hasPlan);
  if (hasPlan) {
    planHero.src = apartment.plan;
    planHero.alt = `Conceptual floor plan for apartment ${apartment.id} — illustrative layout, not a technical drawing`;
    $('property-plan-thumb').src = apartment.plan;
    $('property-plan-thumb').alt = planHero.alt;
    $('property-plan-link').href = apartment.plan;
    $('property-plan-link').hidden = false;
    $('property-plan-empty').hidden = true;
    $('plan-disclaimer').hidden = false;
    if (apartment.id === '202') $('plan-disclaimer').textContent = 'Conceptual demonstration floor plan for apartment 202. The layout and areas are illustrative, not technical drawings based on measured model dimensions.';
  }
  const pdfDownload = $('pdf-download');
  pdfDownload.hidden = !apartment.pdf;
  if (apartment.pdf) pdfDownload.href = apartment.pdf;
  if (hasPlan) {
    $('property-description-title').textContent = apartment.id === '301'
      ? 'Open-plan living area, workspace and bedroom.'
      : 'Two-bedroom flat with a separate WC.';
    $('property-description').textContent = apartment.id === '301'
      ? 'The visual floor plan reflects the separate 3D demonstration interior: an open-plan living, kitchen and dining area, workspace, corridor, bedroom and en-suite bathroom. The 81 m² area is illustrative and has not been measured from the model.'
      : 'The apartment 202 walkthrough shows a living room with kitchen and dining area, two bedrooms, a hallway, bathroom and separate WC. Its floor plan is a stylised illustration of these spaces, not a measured or geometrically accurate drawing derived from the Appartement model. The 66 m² total and individual room areas are demonstration figures only.';
  }
  $('interior-mini').hidden = apartment.id !== '301';
  $('walk-caption').textContent = apartment.id === '202'
    ? 'Explore the separate Appartement demonstration model (SrMonteiro, CC BY 4.0) on desktop or mobile.'
    : 'Free-roaming tour of a separate demonstration interior, on desktop and mobile.';
  // When a floor plan is available it becomes the main visual; the 3D demo image stays below.
  $('interior-image').hidden = hasPlan || apartment.id !== '301';
  $('visual-placeholder').hidden = hasPlan || isWalk;
  $('interior-disclaimer').hidden = hasPlan || apartment.id !== '301';
  $('property-visual').classList.toggle('placeholder-visual', !hasPlan && !isWalk);
  $('property-visual').classList.toggle('has-interior', !hasPlan && isWalk);

  // V9.1 — kontakt forma za izabrani stan. Backend: Netlify Forms nakon objavljivanja.
  // Portfolio demo: no enquiry forms or investor contact workflow.
  const directUrl = new URL('./stan.html', window.location.href);
  directUrl.searchParams.set('stan', apartment.id);
  directUrl.hash = '';
  const shareTitle = `${name} | Digital Nest 3D Real Estate`;
  const shareDescription = `${name} · ${apartment.floor === 1 ? 'First' : apartment.floor === 2 ? 'Second' : apartment.floor === 3 ? 'Third' : apartment.floor} floor · ${apartment.area} m² (demo). Explore the floor plan, brochure and 3D walkthrough.`;
  const shareFeedback = $('share-feedback');
  const host = window.location.hostname;
  const privateHost = host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1' ||
    /^192\.168\./.test(host) || /^10\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host);
  $('share-local-note').hidden = !privateHost;
  if (privateHost) {
    const isLoopback = host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1';
    $('share-local-note').textContent = isLoopback
      ? 'A localhost link only works on this device. To test on another device connected to the same Wi-Fi, use your computer’s local IP address. A public link will be available after deployment.'
      : 'This local preview link works only on devices connected to the same network while your development server is running. A public link will be available after deployment.';
  }

  async function copyDirectLink(link) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(link);
        return;
      } catch (_) {
        // Nezaštićeni lokalni HTTP ponekad blokira Clipboard API.
      }
    }
    const field = document.createElement('textarea');
    field.value = link;
    field.setAttribute('readonly', '');
    field.setAttribute('aria-hidden', 'true');
    field.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(field);
    try {
      field.focus();
      field.select();
      field.setSelectionRange(0, field.value.length); // Safari/iOS fallback
      if (!document.execCommand('copy')) throw new Error('Clipboard unsupported');
    } finally {
      field.remove();
    }
  }

  $('share-apartment').addEventListener('click', async () => {
    shareFeedback.textContent = '';
    const link = directUrl.toString();
    const isTouchDevice = window.matchMedia?.('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
    // Na telefonu se otvara sistemski Share Sheet (poruke, Viber, WhatsApp...).
    // Na desktopu se kopira direktan link bez dodatnog dijaloga.
    if (isTouchDevice && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: shareDescription, url: link });
        shareFeedback.textContent = 'The apartment link is ready to share.';
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return; // korisnik je zatvorio sistemski dijalog
        // Neuspeh sistemskog dijaloga: pokušaj kopiranja linka.
      }
    }
    try {
      await copyDirectLink(link);
      shareFeedback.textContent = 'Apartment link copied. You can share it by message or email.';
    } catch (error) {
      shareFeedback.textContent = 'The link could not be copied automatically. Copy this page’s address from your browser.';
    }
  });
}
