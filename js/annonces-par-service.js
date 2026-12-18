const { supabaseUrl, supabasePublishableKey } = window.malicarshopProfessionalConfig;
const priceFormat = new Intl.NumberFormat('fr-FR');
const pageSize = 20;
const params = new URLSearchParams(location.search);
const searchedBusiness = params.get('etablissement');
const query = searchedBusiness || params.get('q');
const carTypes = { Voitures: 'voiture', Motos: 'moto', Utilitaires: 'camion' };

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function offerCard(offer) {
  const card = element('article', '', 'mcs-service-annonce');
  if (offer.image_url) {
    try {
      const url = new URL(offer.image_url, location.href);
      if (url.protocol === 'https:' || url.origin === location.origin) {
        const image = element('img');
        image.alt = offer.title;
        image.src = url.href;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => image.remove(), { once: true });
        card.append(image);
      }
    } catch {
      // Les annonces anciennes peuvent avoir une adresse de photo invalide.
    }
  }
  const body = element('div', '', 'mcs-service-annonce__contenu');
  const description = [offer.seller_name, offer.city].filter(Boolean).join(' · ');
  body.append(element('h3', offer.title), element('p', description));
  const price = Number(offer.price);
  const unit = offer.specialty === 'location' ? ' / jour' : '';
  const amount = price > 0 ? priceFormat.format(price) + ' FCFA' + unit
    : offer.specialty === 'assurance' ? 'Tarif réglementé' : 'Sur devis';
  body.append(element('strong', amount));
  if (offer.description) body.append(element('p', offer.description));
  const raw = String(offer.phone ?? '').replace(/[\s().-]/g, '');
  const phone = /^\d{8}$/.test(raw) ? '+223' + raw : raw;
  if (/^\+[1-9]\d{7,14}$/.test(phone)) {
    const call = element('a', 'Appeler', 'mcs-service-appel');
    call.href = 'tel:' + phone;
    call.setAttribute('aria-label', 'Appeler ' + offer.seller_name);
    body.append(call);
  }
  card.append(body);
  return card;
}

function matchesVehicle(offer) {
  const type = document.querySelector('[data-type].active')?.dataset.type || 'Voitures';
  const category = document.querySelector('#filters [data-cat].active')?.dataset.cat;
  if (offer.category !== carTypes[type] || (category && category !== 'Tout')) return false;
  const values = ['Brand', 'Model', 'Price', 'Location'].map(key =>
    document.getElementById('search' + key)?.value.trim().toLowerCase() || ''
  );
  const [brand, model, price, city] = values;
  return (!brand || String(offer.brand || offer.title).toLowerCase().includes(brand))
    && (!model || String(offer.model || offer.title).toLowerCase().includes(model))
    && (!price || Number(offer.price) <= Number(price))
    && (!city || String(offer.city || '').toLowerCase() === city);
}

function rentalOffers(rows, filters) {
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const types = {
    Voitures: /\b(voiture|voitures|berline|berlines|suv|4x4)\b/,
    Utilitaires: /\b(utilitaire|utilitaires|camion|camions|fourgon|fourgons|minibus|pick-up)\b/,
    Motos: /\b(moto|motos|scooter|scooters)\b/
  };
  const type = types[filters.vehicle];
  const city = normalize(filters.city);
  const available = rows.filter(offer => {
    const vehicle = normalize([offer.title, offer.brand, offer.model, offer.description].join(' '));
    const where = normalize([offer.city, offer.seller_name].join(' '));
    return (!city || where.includes(city))
      && (filters.budget === '' || (Number(offer.price) > 0 && Number(offer.price) <= Number(filters.budget)))
      && (!type || type.test(vehicle))
      && (!filters.chauffeur || vehicle.includes(filters.chauffeur + ' chauffeur'));
  });
  if (filters.sort === 'asc' || filters.sort === 'desc') {
    const direction = filters.sort === 'asc' ? 1 : -1;
    available.sort((a, b) => direction * (Number(a.price) - Number(b.price)));
  }
  return available;
}

function mount(section) {
  const status = section.querySelector('[role="status"]');
  const cards = section.querySelector('.mcs-service-annonces');
  const more = section.querySelector('button');
  const isVehicleList = section.hasAttribute('data-vehicules');
  const isMap = section.hasAttribute('data-carte');
  let specialty = section.dataset.annoncesService;
  let forced = location.hash === '#' + section.id;
  let data = [];
  let offset = 0;
  let hasMore = false;
  let active = null;
  let rentalSearch = null;
  let serviceSearch = null;

  function show() {
    let visible = isVehicleList ? data.filter(matchesVehicle) : data;
    if (rentalSearch) visible = rentalOffers(visible, rentalSearch);
    if (serviceSearch) {
      const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const keywords = serviceSearch.service ? serviceSearch.service.split('|').map(normalize) : [];
      visible = visible.filter(offer => {
        const text = normalize([offer.title, offer.description].join(' '));
        return (!serviceSearch.city || normalize(offer.city).includes(normalize(serviceSearch.city)))
          && (!keywords.length || keywords.some(word => text.includes(word)));
      });
    }
    cards.replaceChildren(...visible.map(offerCard));
    status.textContent = visible.length ? '' : rentalSearch ? 'Aucune annonce de location ne correspond à ces critères.' : section.dataset.vide;
    status.hidden = Boolean(visible.length);
    if (!visible.length && serviceSearch) status.textContent = 'Aucune offre publiée pour ces critères.';
    section.hidden = !forced && !visible.length && !(hasMore && data.length);
    more.hidden = !hasMore;
  }

  async function load() {
    if (!specialty || active) return;
    const controller = new AbortController();
    active = controller;
    more.disabled = true;
    if (!offset) {
      status.hidden = false;
      status.textContent = 'Chargement…';
    }
    const keepSearch = !isMap || specialty === params.get('specialite');
    try {
      const response = await fetch(supabaseUrl + '/rest/v1/rpc/get_public_professional_offers', {
        method: 'POST',
        headers: { apikey: supabasePublishableKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_specialty: specialty, p_query: keepSearch ? query?.slice(0, 100) || null : null, p_offset: offset }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error('Catalogue');
      const rows = await response.json();
      if (controller.signal.aborted || !Array.isArray(rows)) return;
      const page = rows.slice(0, pageSize);
      data.push(...(keepSearch && searchedBusiness ? page.filter(row => row.seller_name === searchedBusiness) : page));
      offset += page.length;
      hasMore = rows.length > pageSize;
      show();
    } catch {
      if (!controller.signal.aborted) {
        status.hidden = false;
        status.textContent = 'Les annonces sont momentanément indisponibles.';
      }
    } finally {
      if (active === controller) {
        active = null;
        more.disabled = false;
      }
    }
  }

  more.addEventListener('click', load);
  if (['transport', 'lavage'].includes(specialty)) {
    section.addEventListener('service:recherche', event => {
      serviceSearch = event.detail;
      forced = Boolean(serviceSearch) || location.hash === '#' + section.id;
      if (!active || offset) show();
    });
  }
  if (specialty === 'location') {
    section.addEventListener('location:recherche', event => {
      rentalSearch = event.detail || null;
      forced = location.hash === '#' + section.id || Boolean(rentalSearch);
      if (active && !offset) {
        section.hidden = !forced;
      } else {
        show();
      }
    });
  }
  if (isVehicleList) {
    document.querySelector('#searchBtn')?.addEventListener('click', show);
    document.getElementById('categoryTabs')?.addEventListener('click', show);
    document.getElementById('filters')?.addEventListener('click', show);
  }

  if (isMap) {
    const choose = value => {
      const next = ['transport', 'lavage'].includes(value) ? value : '';
      if (next === specialty) return;
      active?.abort();
      active = null;
      offset = 0;
      data = [];
      hasMore = false;
      specialty = next;
      forced = Boolean(next);
      cards.replaceChildren();
      section.hidden = !next;
      more.hidden = true;
      if (next) {
        section.querySelector('h2,h3').textContent = next === 'transport' ? 'Transporteurs inscrits' : 'Stations de lavage inscrites';
        load();
      }
    };
    for (const button of document.querySelectorAll('[data-map-filter]')) {
      button.addEventListener('click', () => choose(button.dataset.mapFilter));
    }
    choose(params.get('specialite'));
    if (location.hash === '#' + section.id && !section.hidden) {
      requestAnimationFrame(() => section.scrollIntoView({ block: 'start' }));
    }
    return;
  }

  const target = document.querySelector('[href="#' + section.id + '"]');
  const reveal = () => {
    forced = true;
    section.hidden = false;
    if (!offset) load();
    else show();
  };
  target?.addEventListener('click', reveal);
  if (forced) {
    reveal();
    requestAnimationFrame(() => section.scrollIntoView({ block: 'start' }));
  } else if (!section.hasAttribute('data-sur-demande')) load();
}

for (const section of document.querySelectorAll('[data-annonces-service]')) mount(section);
