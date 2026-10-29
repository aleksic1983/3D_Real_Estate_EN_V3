import { demoApartments, statusNames } from './apartments.js';

const $ = (id) => document.getElementById(id);
const ids = new Set(demoApartments.map((apartment) => apartment.id));
const query = new URLSearchParams(window.location.search);
const valid = (id) => ids.has(id);
const leftDefault = valid(query.get('a')) ? query.get('a') : '301';
const rightRequested = valid(query.get('b')) ? query.get('b') : '202';
let selected = {
  left: leftDefault,
  right: rightRequested === leftDefault ? demoApartments.find((unit) => unit.id !== leftDefault).id : rightRequested
};

for (const side of ['left','right']) {
  const select = $(`${side}-select`);
  for (const unit of demoApartments) {
    const option = document.createElement('option');
    option.value = unit.id;
    option.textContent = `Apartment ${unit.id} · ${unit.area} m²`;
    select.appendChild(option);
  }
  select.addEventListener('change', (event) => {
    const next = event.target.value;
    if (!valid(next)) return;
    const other = side === 'left' ? 'right' : 'left';
    // Ako se izabere isti stan, razmenjujemo kartice umesto dupliranja.
    if (next === selected[other]) selected[other] = selected[side];
    selected[side] = next;
    render();
  });
}

function updateCard(side, apartment) {
  $(`${side}-select`).value = apartment.id;
  $(`${side}-code`).textContent = `UNIT / ${apartment.id}`;
  const name = $(`${side}-title`);
  name.replaceChildren(document.createTextNode(`Apartment ${apartment.id}`));
  const period = document.createElement('span');
  period.textContent = '.';
  name.append(period);
  $(`${side}-status`).textContent = statusNames[apartment.status];
  $(`${side}-status`).className = `status-tag ${apartment.status}`;
  $(`${side}-status-text`).textContent = statusNames[apartment.status];
  $(`${side}-area`).textContent = String(apartment.area);
  $(`${side}-floor`).textContent = `${apartment.floor === 1 ? 'First' : apartment.floor === 2 ? 'Second' : apartment.floor === 3 ? 'Third' : apartment.floor} floor`;
  $(`${side}-rooms`).textContent = apartment.rooms;
  $(`${side}-details`).href = `./stan.html?stan=${encodeURIComponent(apartment.id)}`;
  const hasPlan = Boolean(apartment.plan);
  const hasWalk = Boolean(apartment.walk);
  const photo = $(`${side}-photo`);
  photo.hidden = !hasPlan;
  if (hasPlan) {
    photo.src = apartment.plan;
    photo.alt = `Conceptual floor plan for apartment ${apartment.id}; demonstration layout, not official documentation`;
  }
  $(`${side}-placeholder`).hidden = hasPlan;
  $(`${side}-caption`).hidden = !hasPlan;
  const openPlan = $(`${side}-open-plan`);
  openPlan.hidden = !hasPlan;
  if (hasPlan) openPlan.href = apartment.plan;
  $(`${side}-plan-message`).textContent = hasPlan
    ? apartment.id === '202' ? 'Concept floor plan with two bedrooms, bathroom and separate WC. Not a technical drawing or a precise representation of the 3D model.' : `Conceptual room layout for apartment ${apartment.id}. Not based on measured property plans.`
    : 'A floor plan is not yet available for this demonstration apartment.';
  const pdfLink = $(`${side}-pdf`);
  pdfLink.hidden = !apartment.pdf;
  if (apartment.pdf) pdfLink.href = apartment.pdf;
  $(`${side}-tour`).hidden = !hasWalk;
  $(`${side}-tour`).href = `./walkthrough.html?stan=${encodeURIComponent(apartment.id)}`;
}

function render() {
  const left = demoApartments.find(({id}) => id === selected.left);
  const right = demoApartments.find(({id}) => id === selected.right);
  updateCard('left', left);
  updateCard('right', right);
  const delta = Math.abs(left.area-right.area);
  const largest = left.area > right.area ? left : right;
  $('area-difference').innerHTML = delta
    ? `<strong>AREA DIFFERENCE: ${delta} m²</strong><br>Apartment ${largest.id} has more floor space.`
    : '<strong>ISTA AREA</strong><br>Both apartments have the same floor area.';
  const url = new URL(window.location.href);
  url.searchParams.set('a', left.id);
  url.searchParams.set('b', right.id);
  window.history.replaceState({}, '', url);
  $('back-to-building').href = `./index.html?stan=${encodeURIComponent(left.id)}`;
}
render();
