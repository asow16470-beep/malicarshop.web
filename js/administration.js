const { client, specialties } = window.malicarshopProfessionnels;
const byId = id => document.getElementById(id);
const login = byId('admin-login-form');
const dashboard = byId('admin-dashboard');
const controls = byId('admin-controls');
const section = byId('admin-section');
const filter = byId('admin-filter');
const items = byId('admin-items');
const pageSize = 20;
const filterOptions = {
  profiles: { pending: 'En attente', approved: 'Validés', rejected: 'Refusés' },
  listings: { pending: 'En attente', published: 'Publiées', rejected: 'Refusées', sold: 'Retirées' },
  imports: { pending: 'À traiter', quoted: 'Devis envoyés', unavailable: 'Pièces indisponibles' }
};
const states = {
  pending: 'En attente', approved: 'Profil validé', published: 'Annonce publiée',
  rejected: 'Refus', sold: 'Annonce retirée', quoted: 'Devis envoyé', unavailable: 'Indisponible'
};
const categories = {
  service: 'Service', garage: 'Garage', piece_detachee: 'Pièce détachée',
  voiture: 'Voiture', moto: 'Moto', camion: 'Utilitaire ou camion'
};
const formatDate = new Intl.DateTimeFormat('fr-ML', { dateStyle: 'medium', timeZone: 'Africa/Bamako' });
const formatNumber = new Intl.NumberFormat('fr-ML');
let api;
let offset = 0;
let accountVersion = 0;
let queueVersion = 0;

function feedback(id, text = '', error = false) {
  const node = byId(id);
  node.textContent = text;
  node.toggleAttribute('data-error', error);
  node.hidden = !text;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function clearQueue() {
  queueVersion++;
  items.replaceChildren();
  items.setAttribute('aria-busy', 'false');
  byId('admin-pages').hidden = true;
}

function refuseAccess() {
  clearQueue();
  dashboard.hidden = true;
  feedback('admin-status', 'Accès réservé au compte administrateur.', true);
}

async function showSession(session) {
  const version = ++accountVersion;
  clearQueue();
  dashboard.hidden = true;
  controls.disabled = false;
  byId('admin-account').hidden = !session;
  byId('admin-login').hidden = Boolean(session);
  feedback('admin-status', session ? 'Vérification de l’accès…' : '');
  if (!session) return;

  const { data, error } = await api.rpc('claim_malicarshop_admin');
  if (version !== accountVersion) return;
  if (error || data !== true) {
    feedback('admin-status', error ? 'Accès momentanément indisponible. Rechargez la page.' : 'Accès réservé au compte administrateur.', true);
    return;
  }
  dashboard.hidden = false;
  feedback('admin-status');
  await loadQueue(offset);
}

async function logIn(event) {
  event.preventDefault();
  if (!api) return;
  const submit = login.querySelector('button[type="submit"]');
  submit.disabled = true;
  feedback('admin-login-feedback', 'Connexion…');
  try {
    const { error } = await api.auth.signInWithPassword({
      email: login.elements.email.value.trim(), password: login.elements.password.value
    });
    if (error) {
      const message = error.code === 'email_not_confirmed'
        ? 'Confirmez votre adresse e-mail avant de vous connecter.'
        : 'Connexion impossible. Vérifiez vos identifiants et réessayez.';
      feedback('admin-login-feedback', message, true);
    } else {
      login.reset();
      feedback('admin-login-feedback');
    }
  } catch {
    feedback('admin-login-feedback', 'Connexion momentanément indisponible.', true);
  } finally {
    submit.disabled = false;
  }
}

function photoFor(row) {
  const path = row.details.image_url;
  if (!path) return null;
  try {
    const { supabaseUrl } = window.malicarshopProfessionalConfig;
    const url = new URL(path);
    if (url.origin !== supabaseUrl || !url.pathname.startsWith('/storage/v1/object/public/photos-offres/')) return null;
    const img = element('img');
    img.src = url.href;
    img.alt = 'Photo de l’annonce';
    img.loading = 'lazy';
    return img;
  } catch {
    return null;
  }
}

function cardFor(row, kind) {
  const card = element('article', '', 'pro-card');
  const badge = element('span', states[row.status], 'admin-badge');
  badge.dataset.status = row.status;
  card.append(element('h3', row.title), badge);

  const details = row.details;
  const profile = kind === 'profiles';
  const fields = [
    ['Activité', specialties[row.specialty]], ['Ville', row.city], ['Téléphone', row.phone],
    ['Reçu le', row.submitted_at && formatDate.format(new Date(row.submitted_at))]
  ];
  if (profile) {
    fields.push(['Adresse', details.address], ['Horaires', details.hours],
      ['Coordonnées GPS', [details.latitude, details.longitude].join(', ')]);
  } else {
    const photo = photoFor(row);
    if (photo) card.append(photo);
    fields.push(['Établissement', details.seller], ['Statut du profil', states[details.seller_status]],
      ['Catégorie', categories[details.category]], ['Véhicule', details.vehicle], ['Référence OEM', details.oem],
      ['Prix', details.price != null && formatNumber.format(details.price) + ' ' + details.currency]);
  }
  const list = element('dl', '', 'admin-detail');
  for (const [label, value] of fields) {
    if (value) list.append(element('dt', label), element('dd', value));
  }
  card.append(list);
  if (row.description) card.append(element('p', row.description));

  const actions = element('div', '', 'pro-actions');
  const accept = profile ? 'approved' : 'published';
  if (row.status !== 'sold' && row.status !== accept && (profile || details.seller_status === 'approved')) {
    actions.append(decisionButton(row, kind, accept, profile ? 'Valider le profil' : 'Publier l’annonce'));
  }
  if (row.status === accept || row.status === 'pending') {
    const label = row.status === accept ? 'Retirer de la publication' : 'Refuser';
    actions.append(decisionButton(row, kind, 'rejected', label));
  }
  if (actions.childElementCount) card.append(actions);
  return card;
}

function decisionButton(row, kind, decision, label) {
  const button = element('button', label, 'pro-button' + (decision === 'rejected' ? '' : ' pro-primary'));
  button.type = 'button';
  button.addEventListener('click', () => review(row, kind, decision, label));
  return button;
}

function importCard(row) {
  const card = element('article', '', 'pro-card');
  const badge = element('span', states[row.status], 'admin-badge');
  badge.dataset.status = row.status;
  card.append(element('h3', row.part), badge);
  const list = element('dl', '', 'admin-detail');
  const fields = [
    ['Demande', row.id.slice(0, 8).toUpperCase()], ['Reçue le', formatDate.format(new Date(row.created_at))],
    ['Destination', row.city], ['Quantité', row.quantity], ['Véhicule', row.vehicle],
    ['Source', row.supplier], ['Identifiant produit', row.supplier_reference],
    ['Total', row.quote_total_fcfa && formatNumber.format(row.quote_total_fcfa) + ' FCFA'],
    ['Délai estimé', row.quote_days && row.quote_days + ' jour(s)']
  ];
  for (const [label, value] of fields) {
    if (value) list.append(element('dt', label), element('dd', String(value)));
  }
  card.append(list);
  if (row.notes) card.append(element('p', row.notes));
  if (row.reply) card.append(element('p', row.reply));
  if (row.status !== 'pending') return card;

  const response = element('form', '', 'admin-import-form');
  const outcome = element('select');
  outcome.add(new Option('Proposer un devis', 'quoted'));
  outcome.add(new Option('Pièce indisponible', 'unavailable'));
  const price = element('input');
  price.type = 'number';
  price.min = 1;
  price.max = 1000000000;
  price.required = true;
  const days = element('input');
  days.type = 'number';
  days.min = 1;
  days.max = 365;
  days.required = true;
  const note = element('textarea');
  note.maxLength = 600;
  note.rows = 2;

  function labeled(label, input) {
    const field = element('label', label, 'pro-field');
    field.append(input);
    return field;
  }

  const priceField = labeled('Total avec livraison (FCFA)', price);
  const daysField = labeled('Délai estimé (jours)', days);
  const noteField = labeled('Message pour le client', note);
  const submit = element('button', 'Publier la réponse', 'pro-button pro-primary');
  response.append(labeled('Réponse', outcome), priceField, daysField, noteField, submit);
  outcome.addEventListener('change', () => {
    const quote = outcome.value === 'quoted';
    priceField.hidden = daysField.hidden = !quote;
    price.disabled = days.disabled = !quote;
    note.required = !quote;
  });
  response.addEventListener('submit', event => {
    event.preventDefault();
    const quote = outcome.value === 'quoted';
    replyToImport(row.id, {
      status: outcome.value,
      quote_total_fcfa: quote ? price.valueAsNumber : null,
      quote_days: quote ? days.valueAsNumber : null,
      reply: note.value.trim() || null
    });
  });
  card.append(response);
  return card;
}

async function replyToImport(id, payload) {
  if (controls.disabled) return;
  const version = accountVersion;
  controls.disabled = true;
  feedback('admin-queue-status', 'Enregistrement du devis…');
  try {
    const { data, error } = await api.from('part_import_requests')
      .update(payload).eq('id', id).eq('status', 'pending').select('id').maybeSingle();
    if (version !== accountVersion) return;
    if (error?.code === '42501') return refuseAccess();
    if (error) {
      feedback('admin-queue-status', 'La réponse n’a pas pu être enregistrée. Vérifiez les champs et réessayez.', true);
    } else {
      const message = data ? 'Réponse publiée dans le suivi du client.' : 'Cette demande a déjà été traitée.';
      await loadQueue(offset, message, !data);
    }
  } finally {
    if (version === accountVersion) controls.disabled = false;
  }
}

async function loadImports(newOffset) {
  let query = api.from('part_import_requests').select(
    'id, part, vehicle, city, quantity, supplier, supplier_reference, notes, status, quote_total_fcfa, quote_days, reply, created_at'
  );
  if (filter.value) query = query.eq('status', filter.value);
  return query.order('created_at', { ascending: false }).order('id').range(newOffset, newOffset + pageSize);
}

async function loadQueue(newOffset, message = '', failed = false) {
  if (dashboard.hidden) return;
  clearQueue();
  const version = queueVersion;
  const kind = section.value;
  items.setAttribute('aria-busy', 'true');
  feedback('admin-queue-status', 'Chargement…');
  const { data, error } = kind === 'imports' ? await loadImports(newOffset)
    : await api.rpc('get_malicarshop_admin_queue', {
      p_section: kind, p_status: filter.value || null, p_offset: newOffset
    });
  if (version !== queueVersion) return;
  items.setAttribute('aria-busy', 'false');
  if (error?.code === '42501') return refuseAccess();
  if (error) {
    feedback('admin-queue-status', 'Impossible de charger les demandes. Utilisez « Actualiser ».', true);
    return;
  }
  if (newOffset && !data.length) return loadQueue(newOffset - pageSize, message, failed);
  offset = newOffset;
  items.append(...data.slice(0, pageSize).map(row => kind === 'imports' ? importCard(row) : cardFor(row, kind)));
  const empty = { profiles: 'Aucun profil pour ce statut.', listings: 'Aucune annonce pour ce statut.',
    imports: 'Aucune demande d’importation pour ce statut.' }[kind];
  feedback('admin-queue-status', [message, data.length ? '' : empty].filter(Boolean).join(' '), failed);
  byId('admin-pages').hidden = !offset && data.length <= pageSize;
  byId('admin-previous').hidden = !offset;
  byId('admin-next').hidden = data.length <= pageSize;
}

async function review(row, kind, decision, label) {
  if (controls.disabled || !window.confirm(label + ' — « ' + row.title + ' » ?')) return;
  const version = accountVersion;
  controls.disabled = true;
  feedback('admin-queue-status', 'Enregistrement de la décision…');
  try {
    const { error } = await api.rpc('review_malicarshop_admin_item', {
      p_section: kind, p_id: row.id, p_revision: row.revision, p_decision: decision
    });
    if (version !== accountVersion) return;
    if (error?.code === '42501') return refuseAccess();
    if (error?.message === 'ADMIN_REVIEW_STALE') {
      await loadQueue(offset, 'La fiche ou le statut du professionnel a changé. Vérifiez les données actualisées.', true);
    } else if (error) {
      feedback('admin-queue-status', 'La décision n’a pas pu être enregistrée. Réessayez.', true);
    } else {
      await loadQueue(offset, 'Décision enregistrée.');
    }
  } finally {
    if (version === accountVersion) controls.disabled = false;
  }
}

function updateFilters() {
  filter.replaceChildren(...Object.entries(filterOptions[section.value]).map(
    ([value, label]) => new Option(label, value)
  ), new Option('Tous les statuts', ''));
}

updateFilters();
section.addEventListener('change', () => {
  updateFilters();
  loadQueue(0);
});
filter.addEventListener('change', () => loadQueue(0));
byId('admin-reload').addEventListener('click', () => loadQueue(offset));
byId('admin-previous').addEventListener('click', () => loadQueue(offset - pageSize));
byId('admin-next').addEventListener('click', () => loadQueue(offset + pageSize));
login.addEventListener('submit', logIn);
byId('admin-sign-out').addEventListener('click', async () => {
  const { error } = await api.auth.signOut({ scope: 'local' });
  if (error) feedback('admin-status', 'Déconnexion indisponible. Réessayez.', true);
});

client().then(connection => {
  if (!connection) throw new Error();
  api = connection;
  api.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => showSession(session), 0);
  });
}).catch(() => feedback('admin-status', 'Connexion indisponible. Rechargez la page.', true));
