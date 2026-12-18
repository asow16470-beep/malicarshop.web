import { categoriesForVehicle, conditions, availability } from './catalogue-pieces.js';
import { openInsuranceTariffs, setInsuranceTariffAccount } from './tarifs-assureur.js';

const { client, specialties } = window.malicarshopProfessionnels;
const byId = id => document.getElementById(id);
const authForm = byId('auth-form');
const profileForm = byId('profile-form');
const offerForm = byId('offer-form');
const tabs = [...document.querySelectorAll('[data-panel]')];
const authLinks = [...document.querySelectorAll('[data-auth]')];
const numberFormat = new Intl.NumberFormat('fr-FR');
const pageSize = 20;
const returnUrl = new URL('espace-professionnel.html', location.href);
const entryParams = new URL(location.href).searchParams;
const entryActivity = entryParams.get('activite');
const entryAuth = entryParams.get('connexion');
const entryView = entryParams.get('vue');
const offerStatus = byId('offers-filter');
offerStatus.value = entryParams.get('etat') === 'publiees' ? 'published' : '';
let openPublication = entryView === 'publier';
const recoveryUrl = new URL(returnUrl);
recoveryUrl.searchParams.set('connexion', 'recuperation');
const uploadedTypes = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const statuses = { pending: 'En attente de validation', approved: 'Profil validé', rejected: 'À corriger', published: 'Publiée', sold: 'Retirée' };
const categoryNames = { service: 'Service', garage: 'Garage', piece_detachee: 'Pièce détachée', voiture: 'Voiture', moto: 'Moto', camion: 'Utilitaire ou camion' };
const serviceTitles = {
  concessionnaire: 'Nom du service', garage: 'Nom de la prestation', pieces: 'Nom de la prestation',
  assurance: 'Nom de l’offre d’assurance', location: 'Véhicule ou formule de location',
  transport: 'Nom du service de transport', lavage: 'Nom de la formule de lavage',
  depannage: 'Nom de l’intervention'
};
const descriptions = {
  garage: 'Ex. Réparation, diagnostic, horaires ou véhicules pris en charge',
  pieces: 'Ex. Marque, contenu, garantie ou détails de la prestation',
  assurance: 'Ex. Garanties et conditions',
  location: 'Ex. Véhicule, kilométrage et durée',
  transport: 'Ex. Zones desservies et charge transportée',
  lavage: 'Ex. Prestations comprises et horaires',
  depannage: 'Ex. Zone couverte, horaires et type de véhicule'
};

let api;
let user;
let profile;
let panel = 'profile';
let authMode = 'login';
let recovery = entryAuth === 'recuperation';
let loadedAccount;
let offerRequest = 0;
let offset = 0;
let editing;
let uploaded;
let mapLoading;
let map;
let marker;

function feedback(id, message = '', error = false) {
  const node = byId(id);
  node.textContent = message;
  node.hidden = !message;
  node.toggleAttribute('data-error', error);
}

function options(select, entries, placeholder) {
  const initial = placeholder ? [new Option(placeholder, '')] : [];
  select.replaceChildren(...initial, ...entries.map(([key, label]) => new Option(label, key)));
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function rpc(name, args) {
  const { data, error } = await api.rpc(name, args);
  if (error) throw error;
  return data;
}

function displayAuth(mode, message = '') {
  authMode = mode;
  const titles = { login: 'Se connecter', signup: 'Créer un compte', forgot: 'Réinitialiser le mot de passe', change: 'Choisir un nouveau mot de passe' };
  const submissions = { login: 'Se connecter', signup: 'Créer mon compte', forgot: 'Envoyer le lien', change: 'Enregistrer le mot de passe' };
  const password = authForm.elements.password;
  const email = authForm.elements.email;
  byId('auth-title').textContent = titles[mode];
  byId('auth-submit').textContent = submissions[mode];
  byId('password-field').hidden = mode === 'forgot';
  password.value = '';
  password.required = mode !== 'forgot';
  password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  password.minLength = mode === 'login' ? 0 : 8;
  email.closest('label').hidden = mode === 'change';
  email.required = mode !== 'change';
  for (const button of authLinks) {
    button.hidden = mode === 'change' || (mode === 'login' ? button.dataset.auth === 'login' : button.dataset.auth !== 'login');
  }
  feedback('auth-feedback', message);
}

for (const link of authLinks) link.addEventListener('click', () => displayAuth(link.dataset.auth));
if (entryAuth === 'inscription') displayAuth('signup');
authForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!api) return;
  const submit = byId('auth-submit');
  submit.disabled = true;
  const email = authForm.elements.email.value.trim();
  const password = authForm.elements.password.value;
  const mode = authMode;
  feedback('auth-feedback', 'Traitement en cours…');
  try {
    let result;
    if (mode === 'signup') {
      result = await api.auth.signUp({ email, password, options: { emailRedirectTo: returnUrl.href } });
    } else if (mode === 'forgot') {
      result = await api.auth.resetPasswordForEmail(email, { redirectTo: recoveryUrl.href });
    } else if (mode === 'change') {
      result = await api.auth.updateUser({ password });
    } else {
      result = await api.auth.signInWithPassword({ email, password });
    }
    if (result.error) throw result.error;
    if (mode === 'signup' && !result.data?.session) {
      displayAuth('login', 'Consultez votre e-mail pour confirmer votre compte, puis connectez-vous.');
    } else if (mode === 'forgot') {
      displayAuth('login', 'Si cette adresse est associée à un compte, vous recevrez un lien.');
    } else if (mode === 'change') {
      recovery = false;
      history.replaceState(null, '', returnUrl);
      showSession(user);
    }
  } catch (error) {
    const mailError = /email|mail|smtp/i.test(error.message || '') && !['invalid_credentials', 'email_not_confirmed'].includes(error.code);
    let message = 'Impossible de terminer cette action. Réessayez dans quelques instants.';
    if (error.code === 'invalid_credentials') message = 'Adresse e-mail ou mot de passe incorrect.';
    if (error.code === 'email_not_confirmed') message = 'Confirmez votre adresse e-mail avant de vous connecter.';
    if (error.code === 'over_email_send_rate_limit') message = 'Attendez quelques minutes avant de demander un nouveau lien.';
    else if (mailError && ['signup', 'forgot'].includes(mode)) message = 'L’e-mail n’a pas pu être envoyé. Réessayez plus tard.';
    feedback('auth-feedback', message, true);
  } finally {
    submit.disabled = false;
  }
});

options(profileForm.elements.specialty, Object.entries(specialties), 'Choisir une activité');
options(offerForm.elements.item_condition, Object.entries(conditions));
options(offerForm.elements.availability, Object.entries(availability));

function showPanel(name) {
  panel = name;
  byId('profile').hidden = name !== 'profile';
  byId('offers').hidden = name !== 'offers';
  byId('insurance-tariffs').hidden = name !== 'tarifs';
  if (name !== 'offers') byId('offer-editor').hidden = true;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.panel === name));
  if (name === 'offers') {
    showDraftDownloads();
    loadOffers(0);
  }
  if (name === 'tarifs') openInsuranceTariffs();
}

for (const tab of tabs) tab.addEventListener('click', () => showPanel(tab.dataset.panel));

async function showSession(account, event) {
  user = account;
  if (event === 'PASSWORD_RECOVERY') recovery = true;
  byId('connection-status').hidden = true;
  byId('dashboard').hidden = !user || recovery;
  byId('login').hidden = Boolean(user) && !recovery;
  if (recovery && user) {
    if (authMode !== 'change') displayAuth('change');
    return;
  }
  if (!user) {
    setInsuranceTariffAccount();
    loadedAccount = null;
    profile = null;
    ++offerRequest;
    profileForm.reset();
    offerForm.reset();
    setPoint(null, null);
    byId('offer-list').replaceChildren();
    byId('offer-editor').hidden = true;
    byId('local-draft-tools').hidden = true;
    if (recovery && !account) {
      recovery = false;
      displayAuth('forgot', 'Ce lien n’est plus valide. Demandez un nouveau lien.');
    }
    return;
  }
  if (loadedAccount === user.id) return;
  loadedAccount = user.id;
  setInsuranceTariffAccount();
  profile = null;
  profileForm.reset();
  setPoint(null, null);
  showPanel('profile');
  const accountId = user.id;
  const loaded = await loadProfile(accountId);
  if (user?.id !== accountId || !loaded) return;
  if (openPublication) {
    if (profile) startPublication();
    else feedback('profile-feedback', 'Enregistrez votre profil pour pouvoir publier une annonce.');
  } else if (entryView === 'annonces') {
    showPanel('offers');
    byId('offers-title').focus();
  } else if (entryView === 'carte') {
    showProfileLocation();
  }
}

async function loadProfile(accountId) {
  const submit = profileForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  feedback('profile-state', 'Chargement du profil…');
  try {
    const [data] = await rpc('get_my_professional_profile');
    if (user?.id !== accountId) return;
    profile = data || null;
    profileForm.reset();
    if (profile) {
      for (const key of ['business_name', 'specialty', 'city', 'business_phone', 'address_hint', 'opening_hours', 'public_description']) {
        profileForm.elements[key].value = profile[key] ?? '';
      }
      profileForm.elements.consent.checked = Boolean(profile.business_phone);
      setPoint(profile.latitude, profile.longitude, true);
    } else {
      if (Object.hasOwn(specialties, entryActivity)) profileForm.elements.specialty.value = entryActivity;
      setPoint(null, null);
    }
    updateProfileState();
    submit.disabled = false;
    return true;
  } catch {
    if (user?.id === accountId) feedback('profile-state', 'Impossible de charger le profil. Rechargez la page pour réessayer.', true);
  }
}

function updateProfileState() {
  setInsuranceTariffAccount(api, user?.id, profile);
  feedback('profile-state', profile
    ? statuses[profile.status] + ' · ' + specialties[profile.specialty]
    : 'Renseignez votre établissement pour déposer vos produits et services.');
}

function setPoint(lat, lng, center = false) {
  const { latitude, longitude } = profileForm.elements;
  latitude.value = Number.isFinite(lat) ? Number(lat.toFixed(6)) : '';
  longitude.value = Number.isFinite(lng) ? Number(lng.toFixed(6)) : '';
  refreshPoint(center);
}

function refreshPoint(center = false) {
  const { latitude, longitude } = profileForm.elements;
  const lat = latitude.valueAsNumber;
  const lng = longitude.valueAsNumber;
  const valid = Number.isFinite(lat) && Number.isFinite(lng) && latitude.validity.valid && longitude.validity.valid;
  byId('gps-status').textContent = valid ? 'Position enregistrable · ' + lat + ', ' + lng : '';
  if (!map) return;
  if (!valid) {
    marker?.remove();
    marker = null;
    return;
  }
  if (marker) marker.setLatLng([lat, lng]);
  else marker = L.circleMarker([lat, lng], { radius: 8, color: '#102c43', fillOpacity: 1 }).addTo(map);
  if (center) map.setView([lat, lng], 15);
}

for (const coord of ['latitude', 'longitude']) profileForm.elements[coord].addEventListener('input', () => refreshPoint(true));
byId('gps').disabled = !navigator.geolocation;
byId('gps').addEventListener('click', () => {
  const button = byId('gps');
  const accountId = user?.id;
  button.disabled = true;
  byId('gps-status').textContent = 'Localisation en cours…';
  navigator.geolocation.getCurrentPosition(position => {
    if (user?.id === accountId) setPoint(position.coords.latitude, position.coords.longitude, true);
    button.disabled = false;
  }, () => {
    if (user?.id === accountId) byId('gps-status').textContent = 'Position indisponible. Utilisez la carte ou saisissez vos coordonnées.';
    button.disabled = false;
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
});

function loadMapLibrary() {
  if (window.L) return Promise.resolve();
  if (mapLoading) return mapLoading;
  const css = element('link');
  css.rel = 'stylesheet';
  css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
  css.crossOrigin = 'anonymous';
  document.head.append(css);
  mapLoading = new Promise((resolve, reject) => {
    const script = element('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    script.crossOrigin = 'anonymous';
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return mapLoading;
}

byId('show-pin-map').addEventListener('click', async () => {
  const button = byId('show-pin-map');
  const mapElement = byId('pin-map');
  mapElement.hidden = !mapElement.hidden;
  button.setAttribute('aria-expanded', String(!mapElement.hidden));
  if (mapElement.hidden) return;
  try {
    await loadMapLibrary();
    if (!map) {
      map = L.map(mapElement, { scrollWheelZoom: false }).setView([17, -3.5], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      map.on('click', ({ latlng }) => setPoint(latlng.lat, latlng.wrap().lng));
    }
    map.invalidateSize();
    refreshPoint(true);
    if (!marker) byId('gps-status').textContent = 'Touchez la carte pour placer votre établissement.';
  } catch {
    mapElement.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    byId('gps-status').textContent = 'Carte indisponible. Vous pouvez saisir les coordonnées.';
    byId('manual-gps').open = true;
  }
});

profileForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!user) return;
  const accountId = user.id;
  const f = profileForm.elements;
  const values = {
    business_name: f.business_name.value.trim(), specialty: f.specialty.value, city: f.city.value.trim(),
    latitude: f.latitude.valueAsNumber, longitude: f.longitude.valueAsNumber,
    business_phone: numberForPhone(f.business_phone.value),
    address_hint: f.address_hint.value.trim(), opening_hours: f.opening_hours.value.trim(),
    public_description: f.public_description.value.trim()
  };
  if (!/^\+[1-9]\d{7,14}$/.test(values.business_phone)) {
    feedback('profile-feedback', 'Indiquez un téléphone professionnel avec son indicatif ou un numéro malien à huit chiffres.', true);
    f.business_phone.focus();
    return;
  }
  if (!Number.isFinite(values.latitude) || !Number.isFinite(values.longitude)) {
    feedback('profile-feedback', 'Indiquez la position de votre établissement avant d’enregistrer.', true);
    byId('gps').focus();
    return;
  }
  const submit = profileForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const params = Object.fromEntries(Object.entries(values).map(([key, value]) => ['p_' + key, value]));
    const status = await rpc('save_professional_profile', { ...params, p_consent: f.consent.checked });
    if (user?.id !== accountId) return;
    profile = { ...values, status };
    updateProfileState();
    const message = status === 'pending'
      ? 'Profil enregistré et envoyé pour validation.'
      : 'Profil enregistré.';
    feedback('profile-feedback', message);
    if (openPublication) startPublication();
  } catch {
    if (user?.id === accountId) feedback('profile-feedback', 'Profil non enregistré. Vérifiez les champs et réessayez.', true);
  } finally {
    submit.disabled = false;
  }
});

function allowedCategories(specialty) {
  if (specialty === 'concessionnaire') return ['voiture', 'moto', 'camion', 'piece_detachee', 'service'];
  if (specialty === 'pieces') return ['piece_detachee', 'service'];
  if (specialty === 'garage') return ['service', 'piece_detachee'];
  return ['service'];
}

function filterPartCategories() {
  const f = offerForm.elements;
  const selected = f.part_category.value;
  const entries = categoriesForVehicle(f.vehicle_type.value);
  options(f.part_category, entries);
  if (entries.some(([key]) => key === selected)) f.part_category.value = selected;
}

function syncOfferFields() {
  const f = offerForm.elements;
  const category = f.category.value;
  const service = category === 'service' || category === 'garage';
  const insurance = service && profile?.specialty === 'assurance';
  byId('vehicle-fields').hidden = service || category === 'piece_detachee';
  byId('part-fields').hidden = category !== 'piece_detachee';
  byId('price-field').hidden = insurance;
  f.price.required = !service;
  f.price.min = service ? '0' : '0.01';
  byId('offer-price-label').textContent = service && profile?.specialty === 'location' ? 'Tarif journalier (FCFA)' : 'Prix (FCFA)';
  byId('price-hint').textContent = service ? 'Laissez vide si le tarif est sur devis.' : '';
  byId('offer-name-label').textContent = service ? serviceTitles[profile?.specialty] || 'Nom du service'
    : category === 'piece_detachee' ? 'Nom de la pièce' : 'Désignation du véhicule';
  f.description.placeholder = category === 'piece_detachee' ? 'Ex. Marque, caractéristiques et garantie' : descriptions[profile?.specialty] || '';
}

function openEditor(offer = null) {
  if (!profile) return;
  editing = offer;
  uploaded = null;
  offerForm.reset();
  const f = offerForm.elements;
  f.phone.value = profile.business_phone || '';
  const categories = allowedCategories(profile.specialty);
  if (offer && !categories.includes(offer.category)) categories.push(offer.category);
  options(f.category, categories.map(value => [value, categoryNames[value]]));
  f.category.disabled = Boolean(offer);
  if (offer) {
    for (const key of ['category', 'title', 'price', 'phone', 'description', 'brand', 'model', 'year']) f[key].value = offer[key] ?? '';
    if (offer.part) {
      f.vehicle_type.value = offer.part.vehicle_type;
      filterPartCategories();
      for (const [key, value] of Object.entries(offer.part)) f[key].value = value ?? '';
    }
  }
  filterPartCategories();
  syncOfferFields();
  byId('photo-hint').textContent = offer?.image_url ? 'Une photo est déjà enregistrée. Choisissez un fichier pour la remplacer.' : 'JPEG, PNG ou WebP, 5 Mo maximum.';
  byId('editor-title').textContent = offer ? 'Modifier l’annonce' : 'Publier une annonce';
  feedback('editor-feedback');
  byId('offer-editor').hidden = false;
  byId('editor-title').focus();
}

offerForm.elements.category.addEventListener('change', syncOfferFields);
offerForm.elements.vehicle_type.addEventListener('change', filterPartCategories);
function startPublication() {
  if (!user || recovery) return;
  if (!profile) {
    openPublication = true;
    showPanel('profile');
    feedback('profile-feedback', 'Enregistrez votre profil pour pouvoir publier une annonce.');
    profileForm.elements.business_name.focus();
    return;
  }
  openPublication = false;
  showPanel('offers');
  openEditor();
}

function showProfileLocation() {
  if (!user || recovery) return;
  showPanel('profile');
  const button = byId('show-pin-map');
  if (byId('pin-map').hidden) button.click();
  button.focus({ preventScroll: true });
  byId('profile-location').scrollIntoView({ block: 'start' });
}

const localDrafts = [
  { id: 'download-parts-drafts', key: 'mcs.parts.v1', filename: 'brouillons-pieces-malicarshop.json' },
  { id: 'download-rental-drafts', key: 'mcs_location_drafts_v1', filename: 'brouillons-location-malicarshop.json' }
];

function storedDrafts(key) {
  try {
    const value = localStorage.getItem(key);
    const drafts = JSON.parse(value || '[]');
    return Array.isArray(drafts) && drafts.length ? value : null;
  } catch {
    return null;
  }
}

function showDraftDownloads() {
  if (!user || recovery) return;
  for (const { id, key } of localDrafts) byId(id).hidden = !storedDrafts(key);
  byId('local-draft-tools').hidden = localDrafts.every(({ id }) => byId(id).hidden);
}

for (const { id, key, filename } of localDrafts) {
  byId(id).addEventListener('click', () => {
    if (!user || recovery) return;
    const data = storedDrafts(key);
    if (!data) return;
    const href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    const link = element('a');
    link.href = href;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
}

byId('add-offer').addEventListener('click', startPublication);
byId('locate-profile').addEventListener('click', showProfileLocation);
byId('cancel-offer').addEventListener('click', () => {
  byId('offer-editor').hidden = true;
  byId('add-offer').focus();
});

function numberForPhone(input) {
  const value = input.replace(/[\s().-]/g, '').replace(/^00(?=[1-9])/, '+');
  return /^\d{8}$/.test(value) ? '+223' + value : value;
}

async function uploadPhoto(file, accountId) {
  if (!file) return null;
  if (!uploadedTypes[file.type] || file.size > 5242880) throw new Error('OFFER_PHOTO_FORMAT');
  if (uploaded?.file === file) return uploaded.url;
  const path = accountId + '/' + crypto.randomUUID() + '.' + uploadedTypes[file.type];
  const bucket = api.storage.from('photos-offres');
  const { error } = await bucket.upload(path, file, { contentType: file.type });
  if (error) throw error;
  const url = bucket.getPublicUrl(path).data.publicUrl;
  uploaded = { file, url };
  return url;
}

offerForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!profile || !user) return;
  const accountId = user.id;
  const f = offerForm.elements;
  const phone = numberForPhone(f.phone.value);
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    feedback('editor-feedback', 'Utilisez un numéro malien à huit chiffres ou un numéro avec indicatif international.', true);
    f.phone.focus();
    return;
  }
  const category = f.category.value;
  const service = category === 'service' || category === 'garage';
  const p_part = category === 'piece_detachee'
    ? Object.fromEntries(['market', 'vehicle_type', 'part_category', 'oem_reference', 'item_condition', 'availability'].map(key => [key, f[key].value]))
    : null;
  const params = {
    p_id: editing?.id ?? null, p_category: category, p_title: f.title.value, p_description: f.description.value, p_phone: phone,
    p_price: profile.specialty === 'assurance' && service ? 0 : Number(f.price.value),
    p_make: !p_part && !service ? f.brand.value : null, p_model: !p_part && !service ? f.model.value : null,
    p_year: !p_part && !service && f.year.value ? Number(f.year.value) : null, p_part
  };
  const submit = offerForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  byId('cancel-offer').disabled = true;
  feedback('editor-feedback', 'Enregistrement de l’offre…');
  try {
    const url = await uploadPhoto(f.photo.files[0], accountId);
    if (user?.id !== accountId) return;
    await rpc('save_professional_offer', { ...params, p_photo_url: url });
    if (user?.id !== accountId) return;
    byId('offer-editor').hidden = true;
    const message = editing?.status === 'published'
      ? 'Annonce modifiée. Retrouvez-la dans « En attente de validation ».'
      : 'Annonce enregistrée et envoyée pour validation.';
    await loadOffers(offset, message);
  } catch (error) {
    if (user?.id !== accountId) return;
    const messages = {
      OFFER_PHOTO_FORMAT: 'La photo doit être au format JPEG, PNG ou WebP et peser au maximum 5 Mo.',
      OFFER_VERIFIED_PART_LOCKED: 'Cette pièce a des compatibilités vérifiées. Créez une nouvelle offre pour changer sa référence ou sa désignation.',
      OFFER_CATEGORY_NOT_ALLOWED: 'Ce type d’offre ne correspond plus à votre activité. Vous pouvez retirer cette ancienne offre.'
    };
    feedback('editor-feedback', messages[error.message] || 'Offre non enregistrée. Vérifiez les informations et réessayez.', true);
  } finally {
    submit.disabled = false;
    byId('cancel-offer').disabled = false;
  }
});

function offerCard(offer) {
  const card = element('article', '', 'pro-card');
  card.append(element('h3', offer.title), element('p', categoryNames[offer.category], 'pro-muted'));
  const state = statuses[offer.status] || 'Statut indisponible';
  card.append(element('p', state));
  if (offer.price > 0) card.append(element('strong', numberFormat.format(offer.price) + ' FCFA'));
  const actions = element('div', '', 'pro-actions');
  const edit = element('button', offer.status === 'sold' ? 'Resoumettre' : 'Modifier', 'pro-button');
  edit.type = 'button';
  edit.addEventListener('click', () => openEditor(offer));
  actions.append(edit);
  if (offer.status !== 'sold') {
    const withdraw = element('button', 'Retirer', 'pro-button');
    withdraw.type = 'button';
    withdraw.addEventListener('click', async () => {
      if (!confirm('Retirer cette offre du catalogue ? Vous pourrez la resoumettre.')) return;
      const accountId = user?.id;
      withdraw.disabled = true;
      try {
        if (!await rpc('withdraw_professional_offer', { p_id: offer.id })) throw new Error();
        if (user?.id === accountId) loadOffers(offset, 'Annonce retirée.');
      } catch {
        if (user?.id === accountId) feedback('offers-status', 'Impossible de retirer cette offre. Réessayez.', true);
        withdraw.disabled = false;
      }
    });
    actions.append(withdraw);
  }
  card.append(actions);
  return card;
}

async function loadOffers(newOffset, message) {
  const request = ++offerRequest;
  byId('offer-list').replaceChildren();
  byId('offer-pages').hidden = true;
  if (!profile) {
    feedback('offers-status', 'Enregistrez votre profil avant de publier une annonce.');
    return;
  }
  byId('offers-help').textContent = profile.status === 'approved'
    ? 'Les annonces deviennent visibles après validation.'
    : 'Vous pouvez préparer vos annonces pendant la vérification de votre profil.';
  feedback('offers-status', 'Chargement des annonces…');
  try {
    const filter = offerStatus.value || null;
    const rows = await rpc('get_my_professional_offers', { p_offset: newOffset, p_status: filter });
    if (request !== offerRequest || panel !== 'offers') return;
    if (newOffset && !rows.length) {
      await loadOffers(Math.max(0, newOffset - pageSize), message);
      return;
    }
    offset = newOffset;
    byId('offer-list').append(...rows.slice(0, pageSize).map(offerCard));
    const empty = filter === 'published' ? 'Vous n’avez aucune annonce publiée.'
      : 'Vous n’avez aucune annonce pour cet état.';
    feedback('offers-status', message || (rows.length ? '' : empty));
    byId('offer-pages').hidden = !offset && rows.length <= pageSize;
    byId('offers-back').hidden = !offset;
    byId('offers-next').hidden = rows.length <= pageSize;
  } catch {
    if (request === offerRequest) feedback('offers-status', 'Impossible de charger les annonces. Ouvrez à nouveau « Mes annonces » pour réessayer.', true);
  }
}

offerStatus.addEventListener('change', () => loadOffers(0));
byId('offers-back').addEventListener('click', () => loadOffers(Math.max(0, offset - pageSize)));
byId('offers-next').addEventListener('click', () => loadOffers(offset + pageSize));
byId('sign-out').addEventListener('click', async () => {
  const { error } = await api.auth.signOut({ scope: 'local' });
  if (error) feedback('connection-status', 'Déconnexion indisponible. Réessayez.', true);
});

client().then(connection => {
  if (!connection) throw new Error();
  api = connection;
  api.auth.onAuthStateChange((event, session) => {
    setTimeout(() => showSession(session?.user, event), 0);
  });
}).catch(() => feedback('connection-status', 'Connexion indisponible. Rechargez la page pour réessayer.', true));
