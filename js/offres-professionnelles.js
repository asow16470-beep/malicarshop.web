const { client, specialties } = window.malicarshopProfessionnels;
const form = document.getElementById('public-filters');
const status = document.getElementById('public-status');
const grid = document.getElementById('public-offers');
const more = document.getElementById('public-more');
const format = new Intl.NumberFormat('fr-FR');
const pageSize = 20;
const currentUrl = new URL(location.href);
const requestedSpecialty = currentUrl.searchParams.get('specialite');
let offset = 0;
let request = 0;

for (const [key, label] of Object.entries(specialties)) form.elements.specialty.add(new Option(label, key));
if (Object.hasOwn(specialties, requestedSpecialty)) form.elements.specialty.value = requestedSpecialty;
form.elements.query.value = currentUrl.searchParams.get('q')?.slice(0, 100) ?? '';

function element(tag, text, style) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.className = style;
  return node;
}

function showOffer(offer) {
  const card = element('article', '', 'pro-card');
  if (offer.image_url) {
    try {
      const source = new URL(offer.image_url, location.href);
      if (source.protocol === 'https:' || source.origin === location.origin) {
        const image = element('img');
        image.alt = offer.title;
        image.src = source.href;
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => image.remove(), { once: true });
        card.append(image);
      }
    } catch {
      // Une photo ancienne peut avoir une adresse invalide.
    }
  }
  card.append(element('h3', offer.title),
    element('p', [offer.seller_name, offer.city].filter(Boolean).join(' · '), 'pro-muted'),
    element('p', specialties[offer.specialty], 'pro-muted'));
  const vehicle = [offer.brand, offer.model, offer.year].filter(Boolean).join(' · ');
  if (vehicle) card.append(element('p', vehicle));
  const price = Number(offer.price);
  const amount = price > 0 ? format.format(price) + ' FCFA' + (offer.specialty === 'location' ? ' / jour' : '')
    : offer.specialty === 'assurance' ? 'Tarif réglementé' : 'Sur devis';
  card.append(element('strong', amount));
  if (offer.description) card.append(element('p', offer.description));
  const raw = String(offer.phone ?? '').replace(/[\s().-]/g, '');
  const phone = /^\d{8}$/.test(raw) ? '+223' + raw : raw;
  if (/^\+[1-9]\d{7,14}$/.test(phone)) {
    const call = element('a', 'Contacter le professionnel', 'pro-button');
    call.href = 'tel:' + phone;
    card.append(call);
  }
  return card;
}

async function loadOffers(append = false) {
  const sequence = ++request;
  if (!append) {
    offset = 0;
    grid.replaceChildren();
  }
  more.hidden = true;
  grid.setAttribute('aria-busy', 'true');
  status.textContent = 'Chargement des offres…';
  const specialty = form.elements.specialty.value;
  const query = form.elements.query.value.trim();
  const url = new URL(location.href);
  for (const [key, value] of [['specialite', specialty], ['q', query]]) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(null, '', url);
  try {
    const api = await client();
    const { data, error } = await api.rpc('get_public_professional_offers', {
      p_specialty: specialty || null, p_query: query || null, p_offset: offset
    });
    if (sequence !== request) return;
    if (error) throw error;
    const cards = data.slice(0, pageSize).map(showOffer);
    grid.append(...cards);
    offset += cards.length;
    status.textContent = offset ? offset + (offset === 1 ? ' offre affichée' : ' offres affichées') : 'Aucune offre publiée pour cette recherche.';
    more.hidden = data.length <= pageSize;
    if (append && cards.length) {
      cards[0].tabIndex = -1;
      cards[0].focus();
    }
  } catch {
    if (sequence === request) status.textContent = 'Les offres sont momentanément indisponibles. Relancez la recherche.';
  } finally {
    if (sequence === request) grid.setAttribute('aria-busy', 'false');
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  loadOffers();
});
form.elements.specialty.addEventListener('change', () => loadOffers());
more.addEventListener('click', () => loadOffers(true));
loadOffers();
