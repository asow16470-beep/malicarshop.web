import { getPublicProfiles, hasPublicPosition } from './profils-publics.js';

const pageSize = 8;
const params = new URLSearchParams(location.search);
const requestedBusiness = params.get('etablissement');
const requestedQuery = params.get('q');

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function profileCard(profile) {
  const card = element('article', '', 'mcs-service-annonce mcs-specialiste');
  const body = element('div', '', 'mcs-service-annonce__contenu');
  body.append(element('h3', profile.business_name));
  const address = [profile.city, profile.address_hint].filter(Boolean).join(' · ');
  if (address) body.append(element('p', address, 'mcs-specialiste__detail'));
  if (profile.opening_hours) body.append(element('p', profile.opening_hours, 'mcs-specialiste__detail'));
  if (profile.public_description) body.append(element('p', profile.public_description));

  const actions = element('div', '', 'mcs-specialiste__actions');
  if (typeof profile.business_phone === 'string' && /^\+[1-9]\d{7,14}$/.test(profile.business_phone)) {
    const call = element('a', 'Appeler', 'mcs-service-appel');
    call.href = 'tel:' + profile.business_phone;
    call.setAttribute('aria-label', 'Appeler ' + profile.business_name);
    actions.append(call);
  }
  if (hasPublicPosition(profile)) {
    const map = new URL('index.html', location.href);
    map.search = new URLSearchParams({
      acteur: profile.business_name, ville: profile.city || '', specialite: profile.specialty,
      lat: profile.latitude, lng: profile.longitude
    });
    map.hash = 'carte-acteurs';
    const link = element('a', 'Voir sur la carte', 'mcs-service-appel mcs-specialiste__carte');
    link.href = map;
    link.setAttribute('aria-label', 'Voir ' + profile.business_name + ' sur la carte');
    actions.append(link);
  }
  if (actions.childElementCount) body.append(actions);
  card.append(body);
  return card;
}

const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim();

function mount(section) {
  const specialty = section.dataset.specialistes;
  const status = section.querySelector('[data-specialistes-statut]');
  const grid = section.querySelector('[data-specialistes-liste]');
  const more = section.querySelector('[data-specialistes-plus]');
  const garageSearch = specialty === 'garage' ? document.getElementById('searchInput') : null;
  let data = [];
  let ready = false;
  let limit = pageSize;

  if (garageSearch && requestedQuery) garageSearch.value = requestedQuery;
  function render() {
    if (!ready) return;
    const terms = normalize(garageSearch ? garageSearch.value : requestedQuery).split(/\s+/).filter(Boolean);
    const category = garageSearch
      ? normalize(document.querySelector('.category.active[data-category]')?.dataset.category)
      : '';
    const rows = data.filter(profile => {
      if (profile.specialty !== specialty || (requestedBusiness && profile.business_name !== requestedBusiness)) return false;
      const searchable = normalize([profile.business_name, profile.city, profile.address_hint, profile.public_description].join(' '));
      return terms.every(term => searchable.includes(term)) && (!category || searchable.includes(category));
    });
    grid.replaceChildren(...rows.slice(0, limit).map(profileCard));
    status.hidden = rows.length > 0;
    if (!rows.length) {
      status.textContent = terms.length || category || requestedBusiness
        ? 'Aucun spécialiste validé ne correspond à cette recherche.'
        : section.dataset.specialistesVide;
    }
    more.hidden = rows.length <= limit;
  }

  more.addEventListener('click', () => {
    const previous = limit;
    limit += pageSize;
    render();
    const card = grid.children[previous];
    if (card) {
      card.tabIndex = -1;
      card.focus();
    }
  });
  const filterChanged = () => {
    limit = pageSize;
    render();
  };
  garageSearch?.addEventListener('input', filterChanged);
  section.addEventListener('specialistes:filtre', filterChanged);

  getPublicProfiles(section.hasAttribute('data-specialistes-tous') ? '' : specialty).then(rows => {
    data = rows;
    ready = true;
    grid.setAttribute('aria-busy', 'false');
    render();
  }).catch(() => {
    grid.setAttribute('aria-busy', 'false');
    status.textContent = 'Les fiches des spécialistes sont momentanément indisponibles.';
  });
}

for (const section of document.querySelectorAll('[data-specialistes]')) mount(section);
