import { amountFormat, fillOptions, ratingLimit, ratingUnit } from './assurance-options.js';

const byId = id => document.getElementById(id);
const form = byId('insurance-simulation');
const results = byId('insurance-results');
const status = byId('simulation-status');
const grid = byId('insurance-matches');
const { supabaseUrl, supabasePublishableKey } = window.malicarshopProfessionalConfig;
let request;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function insurerCard(offers, duration) {
  const { insurer, city, phone } = offers[0];
  const card = node('article', '', 'insurance-partner');
  card.append(node('h3', insurer));
  if (city) card.append(node('p', city, 'service-muted'));
  const list = node('ul', '', 'insurance-offers');
  for (const offer of offers) {
    const item = node('li');
    item.append(node('h4', offer.title),
      node('strong', amountFormat.format(offer.total_fcfa) + ' FCFA', 'insurance-prime'),
      node('p', 'Prime TTC pour ' + duration + ' mois', 'service-muted'));
    if (offer.terms) item.append(node('p', offer.terms));
    if (offer.valid_until) {
      const end = new Date(offer.valid_until + 'T12:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC' });
      item.append(node('p', 'Tarif valable jusqu’au ' + end, 'service-muted'));
    }
    list.append(item);
  }
  card.append(list);
  if (/^\+[1-9]\d{7,14}$/.test(phone || '')) {
    const call = node('a', 'Contacter l’assureur', 'service-button');
    call.href = 'tel:' + phone;
    call.setAttribute('aria-label', 'Contacter ' + insurer);
    card.append(call);
  }
  return card;
}

function syncRating() {
  const vehicle = form.elements.vehicle_type.value;
  byId('simulation-rating-label').textContent = ratingUnit(vehicle);
  form.elements.rating.max = ratingLimit(vehicle);
}

fillOptions(form);
form.elements.duration_months.value = '12';
syncRating();
form.addEventListener('input', event => {
  if (event.target.name === 'vehicle_type') {
    form.elements.rating.value = '';
    syncRating();
  }
  if (results.hidden) return;
  request?.abort();
  results.hidden = true;
  results.setAttribute('aria-busy', 'false');
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  request?.abort();
  const current = new AbortController();
  request = current;
  const fields = form.elements;
  const duration = Number(fields.duration_months.value);
  const input = {
    p_vehicle_type: fields.vehicle_type.value, p_vehicle_use: fields.vehicle_use.value,
    p_formula: fields.formula.value, p_rating: fields.rating.valueAsNumber, p_duration: duration
  };
  results.hidden = false;
  results.setAttribute('aria-busy', 'true');
  grid.replaceChildren();
  status.textContent = 'Recherche des tarifs partenaires…';
  const description = [fields.vehicle_type.selectedOptions[0].text, fields.vehicle_use.selectedOptions[0].text,
    fields.formula.selectedOptions[0].text, fields.duration_months.selectedOptions[0].text];
  byId('simulation-context').textContent = description.join(' · ');
  results.focus();
  try {
    const response = await fetch(supabaseUrl + '/rest/v1/rpc/compare_insurance_tariffs', {
      method: 'POST', headers: { apikey: supabasePublishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(input), signal: current.signal
    });
    if (!response.ok) throw new Error();
    const rows = await response.json();
    if (current.signal.aborted) return;
    const providers = new Map();
    for (const offer of rows) {
      const offers = providers.get(offer.partner_number) || [];
      offers.push(offer);
      providers.set(offer.partner_number, offers);
    }
    grid.append(...Array.from(providers.values(), offers => insurerCard(offers, duration)));
    status.textContent = providers.size
      ? amountFormat.format(providers.size) + (providers.size === 1 ? ' assureur partenaire' : ' assureurs partenaires')
      : 'Aucun tarif partenaire ne correspond à ces critères pour le moment.';
  } catch {
    if (!current.signal.aborted) status.textContent = 'Comparaison indisponible. Relancez la simulation dans un instant.';
  } finally {
    if (current === request) results.setAttribute('aria-busy', 'false');
  }
});
