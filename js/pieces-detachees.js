import { categoryLabels, categoriesForVehicle, conditions, availability } from './catalogue-pieces.js';
import { internationalParts } from './pieces-internationales.js';

const catalogUrl = 'https://amwcxhlvkaxkwupozzbe.supabase.co';
const publishableKey = 'sb_publishable_LezGTgT8-sW1nZwm16mEtQ_n_a2r7g-';
const pageSize = 24;

const vehicleSearchTerms = { voiture: 'voiture', moto: 'moto', utilitaire: 'utilitaire' };
const priceFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

const byId = id => document.getElementById(id);
const form = byId('parts-search');
const fields = form.elements;
const marketButtons = [...document.querySelectorAll('[data-market]')];
const vehicleButtons = [...document.querySelectorAll('[data-vehicle]')];
const vehicleFields = ['brand', 'model', 'year', 'engine'];
const strip = byId('category-strip');
const resultSection = byId('annonces');
const resultStatus = byId('result-status');
const grid = byId('result-grid');
const retry = byId('result-retry');
const more = byId('result-more');

let market = location.hash === '#international' ? 'international' : 'local';
let resultsRequest;
let filtersRequest;
let offset = 0;
let activeSearch;

function element(tag, value) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  return node;
}

async function rpc(name, parameters, signal) {
  const response = await fetch(catalogUrl + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(parameters),
    signal
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.code || 'catalogue');
  return data;
}

function filterContext() {
  return {
    p_market: market,
    p_vehicle_type: fields.vehicle.value || null,
    p_brand: fields.brand.value || null,
    p_model: fields.model.value || null,
    p_year: fields.year.value ? Number(fields.year.value) : null
  };
}

function setOptions(name, values, enabled = true) {
  const select = fields[name];
  const selected = select.value;
  const placeholder = select.options[0];
  select.replaceChildren(placeholder, ...values.map(value => new Option(value, value)));
  select.value = values.map(String).includes(selected) ? selected : '';
  select.disabled = !enabled || !values.length;
}

function clearVehicles(from = 0) {
  for (const name of vehicleFields.slice(from)) setOptions(name, []);
}

async function refreshVehicleFilters() {
  filtersRequest?.abort();
  const request = new AbortController();
  filtersRequest = request;
  const context = filterContext();
  const hint = byId('vehicle-hint');
  hint.hidden = true;
  try {
    const data = await rpc('get_part_vehicle_filters', context, request.signal);
    if (request.signal.aborted) return;
    setOptions('brand', data.brands);
    setOptions('model', data.models, Boolean(fields.brand.value));
    setOptions('year', data.years, Boolean(fields.model.value));
    setOptions('engine', data.engines, Boolean(fields.model.value));
    if (!data.brands.length) {
      hint.textContent = 'Les marques et modèles apparaissent avec les premières compatibilités vérifiées pour cette sélection.';
      hint.hidden = false;
    }
    // Une annonce peut disparaître entre deux recherches. Resynchroniser si son filtre a disparu.
    const current = filterContext();
    if (context.p_brand !== current.p_brand || context.p_model !== current.p_model ||
        context.p_year !== current.p_year || (activeSearch?.p_engine && !fields.engine.value)) {
      refreshResults();
    }
  } catch {
    if (request.signal.aborted) return;
    hint.textContent = 'Les filtres de véhicule sont momentanément indisponibles.';
    hint.hidden = false;
  }
}

function syncCategorySelection() {
  for (const button of strip.children) {
    button.setAttribute('aria-pressed', String(button.dataset.category === fields.category.value));
  }
}

function refreshCategories() {
  const previous = fields.category.value;
  const available = categoriesForVehicle(fields.vehicle.value);
  fields.category.replaceChildren(new Option('Toutes', ''));
  strip.replaceChildren();
  for (const [key, label] of [['', 'Toutes'], ...available]) {
    if (key) fields.category.add(new Option(label, key));
    const button = element('button', label);
    button.type = 'button';
    button.dataset.category = key;
    strip.append(button);
  }
  fields.category.value = available.some(([key]) => key === previous) ? previous : '';
  syncCategorySelection();
  strip.scrollLeft = 0;
}

function syncMarket() {
  const international = market === 'international';
  byId('international').hidden = !international;
  byId('result-title').textContent = international ? 'Annonces internationales sur MalicarShop' : 'Pièces du marché local';
  for (const button of marketButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.market === market));
  }
}

function syncExternalSearch() {
  const keywords = [fields.query.value.trim(), fields.brand.value, fields.model.value, fields.year.value,
    fields.engine.value, categoryLabels[fields.category.value], vehicleSearchTerms[fields.vehicle.value]];
  const term = keywords.filter(Boolean).join(' ') || 'auto parts';
  byId('searchAmazon').search = new URLSearchParams({ k: term });
  byId('searchAlibaba').search = new URLSearchParams({ SearchText: term });
}

function externalPartCard(part) {
  const card = element('article');
  card.className = 'parts-card parts-external-card';
  const marketplace = element('span', part.marketplace);
  marketplace.className = 'parts-external-source';
  card.append(marketplace, element('h3', part.title));
  if (part.reference) {
    const reference = element('p', 'Référence indiquée · ' + part.reference);
    reference.className = 'parts-hint';
    card.append(reference);
  }
  const link = element('a', 'Voir sur ' + part.marketplace + ' ↗');
  link.className = 'parts-button';
  link.href = part.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', 'Voir ' + part.title + ' sur ' + part.marketplace);
  card.append(link);
  return card;
}

const searchText = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function showExternalParts(search) {
  const externalGrid = byId('external-parts-grid');
  const status = byId('external-parts-status');
  if (market !== 'international' || !search) {
    externalGrid.replaceChildren();
    status.hidden = true;
    return;
  }

  const terms = searchText(search.p_query || '').split(' ').filter(Boolean);
  const verifiedFilters = search.p_brand || search.p_model || search.p_year || search.p_engine ||
    search.p_condition || search.p_price_min !== null || search.p_price_max !== null;
  const matches = verifiedFilters ? [] : internationalParts.filter(part => {
    const reference = searchText(part.reference || '');
    const words = searchText([part.title, part.marketplace, categoryLabels[part.category], reference,
      reference.replace(/ /g, '')].join(' '));
    return (!search.p_vehicle_type || search.p_vehicle_type === part.vehicle) &&
      (!search.p_category || search.p_category === part.category) && terms.every(term => words.includes(term));
  });

  externalGrid.replaceChildren(...matches.map(externalPartCard));
  status.hidden = matches.length > 0;
  status.textContent = verifiedFilters
    ? 'Vérifiez ces critères directement sur Amazon ou Alibaba.'
    : 'Aucun produit dans cette sélection. Vous pouvez étendre la recherche sur Amazon ou Alibaba.';
}

function contactLink(rawPhone) {
  const phone = String(rawPhone ?? '').replace(/[\s().-]/g, '');
  if (market === 'local' && /^\d{8}$/.test(phone)) return 'tel:+223' + phone;
  if (/^\+[1-9]\d{7,14}$/.test(phone)) return 'tel:' + phone;
  return '';
}

function productImage(rawUrl) {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl, location.href);
    if (url.protocol === 'https:' || url.origin === location.origin) return url.href;
  } catch {
    return null;
  }
  return null;
}

function productCard(part) {
  const card = element('article');
  card.className = 'parts-card';
  const photo = productImage(part.image_url);
  if (photo) {
    const image = element('img');
    image.src = photo;
    image.alt = part.title;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.remove(), { once: true });
    card.append(image);
  }
  card.append(element('h3', part.title), element('strong', priceFormat.format(part.price) + ' FCFA'));

  const details = element('dl');
  for (const [label, value] of [
    ['Référence OEM', part.oem_reference || 'Non renseignée'],
    ['État', conditions[part.condition] || 'Non renseigné'],
    ['Disponibilité', availability[part.availability] || 'À confirmer'],
    ['Vendeur', part.seller_name],
    ['Localisation', part.city || 'Non renseignée']
  ]) {
    const row = element('div');
    row.append(element('dt', label), element('dd', value));
    details.append(row);
  }
  card.append(details);

  if (part.compatibility.length) {
    const fitment = element('details');
    const list = element('ul');
    for (const vehicle of part.compatibility) {
      list.append(element('li', [vehicle.brand, vehicle.model, vehicle.year, vehicle.engine].join(' · ')));
    }
    fitment.append(element('summary', 'Véhicules compatibles (' + part.compatibility.length + ')'), list);
    card.append(fitment);
  } else {
    const unavailable = element('p', 'Compatibilité à confirmer auprès du vendeur.');
    unavailable.className = 'parts-hint';
    card.append(unavailable);
  }

  const phone = contactLink(part.phone);
  if (phone) {
    const contact = element('a', 'Contacter le vendeur');
    contact.className = 'parts-button parts-primary';
    contact.href = phone;
    card.append(contact);
  } else {
    card.append(element('p', 'Coordonnées du vendeur indisponibles.'));
  }
  return card;
}

function validatePrice() {
  const tooLow = fields.min.value !== '' && fields.max.value !== '' &&
    fields.min.valueAsNumber > fields.max.valueAsNumber;
  fields.max.setCustomValidity(tooLow ? 'Le prix maximum doit être supérieur ou égal au prix minimum.' : '');
  return fields.min.validity.valid && fields.max.validity.valid;
}

async function loadPage(append = false) {
  resultsRequest?.abort();
  const request = new AbortController();
  resultsRequest = request;
  grid.setAttribute('aria-busy', 'true');
  retry.hidden = true;
  more.hidden = true;
  resultStatus.textContent = 'Chargement des annonces…';
  try {
    const rows = await rpc('search_part_listings', { ...activeSearch, p_offset: offset }, request.signal);
    if (request.signal.aborted) return;
    const cards = rows.slice(0, pageSize).map(productCard);
    grid.append(...cards);
    if (append && cards.length) {
      cards[0].tabIndex = -1;
      cards[0].focus();
    }
    offset += cards.length;
    resultStatus.textContent = offset
      ? offset + (offset === 1 ? ' pièce affichée' : ' pièces affichées')
      : 'Aucune annonce ne correspond à cette recherche.';
    more.hidden = rows.length <= pageSize;
  } catch (error) {
    if (request.signal.aborted) return;
    const unavailable = error.message === 'PGRST202' || error.message === '42883';
    resultStatus.textContent = unavailable
      ? 'Le catalogue n’est pas encore en service.'
      : 'Impossible de charger les annonces pour le moment.';
    retry.hidden = false;
  } finally {
    if (!request.signal.aborted) grid.setAttribute('aria-busy', 'false');
  }
}

function refreshResults({ focus = false } = {}) {
  resultsRequest?.abort();
  grid.replaceChildren();
  more.hidden = true;
  retry.hidden = true;
  offset = 0;
  syncExternalSearch();
  if (!validatePrice()) {
    showExternalParts();
    grid.setAttribute('aria-busy', 'false');
    resultStatus.textContent = 'Vérifiez les montants saisis.';
    if (focus) form.reportValidity();
    return;
  }

  activeSearch = {
    ...filterContext(),
    p_engine: fields.engine.value || null,
    p_category: fields.category.value || null,
    p_condition: fields.condition.value || null,
    p_query: fields.query.value.trim() || null,
    p_price_min: fields.min.value === '' ? null : fields.min.valueAsNumber,
    p_price_max: fields.max.value === '' ? null : fields.max.valueAsNumber
  };
  showExternalParts(activeSearch);
  loadPage();
  if (focus) resultSection.focus();
}

function selectVehicle(vehicle) {
  fields.vehicle.value = vehicle;
  for (const button of vehicleButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.vehicle === vehicle));
  }
  clearVehicles();
  refreshCategories();
  refreshVehicleFilters();
  refreshResults();
}

for (const button of marketButtons) {
  button.addEventListener('click', () => {
    if (market === button.dataset.market) return;
    market = button.dataset.market;
    clearVehicles();
    syncMarket();
    refreshVehicleFilters();
    refreshResults();
  });
}
for (const button of vehicleButtons) {
  button.addEventListener('click', () => {
    selectVehicle(fields.vehicle.value === button.dataset.vehicle ? '' : button.dataset.vehicle);
  });
}
strip.addEventListener('click', event => {
  const button = event.target.closest('button[data-category]');
  if (!button) return;
  fields.category.value = button.dataset.category === fields.category.value ? '' : button.dataset.category;
  syncCategorySelection();
  refreshResults();
});

form.addEventListener('change', event => {
  const name = event.target.name;
  if (name === 'min' || name === 'max' || name === 'query') return;
  const rank = vehicleFields.indexOf(name);
  if (rank >= 0 && rank < vehicleFields.length - 1) {
    clearVehicles(rank + 1);
    refreshVehicleFilters();
  }
  if (name === 'category') syncCategorySelection();
  refreshResults();
});
form.addEventListener('input', event => {
  if (['min', 'max'].includes(event.target.name)) validatePrice();
  if (event.target.name === 'query') syncExternalSearch();
});
form.addEventListener('submit', event => {
  event.preventDefault();
  refreshResults({ focus: true });
});
form.addEventListener('reset', event => {
  event.preventDefault();
  for (const name of ['query', 'category', 'condition', 'min', 'max']) fields[name].value = '';
  selectVehicle('');
});
more.addEventListener('click', () => loadPage(true));
retry.addEventListener('click', () => {
  if (byId('vehicle-hint').hidden === false) refreshVehicleFilters();
  loadPage(offset > 0);
});

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = element('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

byId('intlCost').addEventListener('submit', event => {
  event.preventDefault();
  const values = new FormData(event.target);
  const total = ['price', 'shipping', 'fees'].reduce((sum, key) => sum + Number(values.get(key)), 0);
  byId('intlTotal').textContent = 'Total estimé ' + priceFormat.format(total) + ' FCFA';
});
byId('intlRequest').addEventListener('submit', event => {
  event.preventDefault();
  const labels = { part: 'Pièce', car: 'Véhicule', qty: 'Quantité', link: 'Lien', notes: 'Précisions' };
  const lines = [...new FormData(event.target)].filter(([, value]) => value.trim());
  const content = ['MalicarShop — Demande d’importation', ...lines.map(([key, value]) => labels[key] + ' — ' + value)];
  download('demande-importation.txt', content.join('\n'), 'text/plain;charset=utf-8');
});


syncMarket();
refreshCategories();
refreshVehicleFilters();
refreshResults();
