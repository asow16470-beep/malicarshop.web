const byId = id => document.getElementById(id);
const panel = byId('import-request');
const form = byId('intlRequest');
const login = byId('import-login');
const history = byId('import-history');
const items = byId('import-history-items');
const more = byId('import-history-more');
const { client } = window.malicarshopProfessionnels;
const pageSize = 12;

const importStatuses = {
  pending: 'En attente d’un devis',
  quoted: 'Devis disponible',
  unavailable: 'Pièce indisponible'
};

let api;
let connecting;
let userId;
let selected;
let requestId;
let signup = false;
let historyVersion = 0;
let offset = 0;

function feedback(message = '') {
  const status = byId('import-feedback');
  status.textContent = message;
  status.hidden = !message;
}

function paragraph(text) {
  const node = document.createElement('p');
  node.textContent = text;
  return node;
}

function cardFor(row) {
  const card = document.createElement('article');
  card.className = 'parts-card';
  const title = document.createElement('h3');
  title.textContent = row.part;
  card.append(title, paragraph(importStatuses[row.status]),
    paragraph('Demande ' + row.id.slice(0, 8).toUpperCase() + ' · ' + row.quantity + ' unité(s) · ' + row.city));
  if (row.status === 'quoted') {
    const price = new Intl.NumberFormat('fr-FR').format(row.quote_total_fcfa);
    card.append(paragraph('Total pour la quantité demandée · ' + price + ' FCFA'),
      paragraph('Délai estimé · ' + row.quote_days + ' jour(s)'));
  }
  if (row.reply) card.append(paragraph(row.reply));
  return card;
}

async function loadHistory(append = false) {
  if (!userId) return;
  const version = ++historyVersion;
  const status = byId('import-history-status');
  if (!append) {
    offset = 0;
    items.replaceChildren();
  }
  more.hidden = true;
  status.textContent = 'Chargement du suivi…';
  const { data, error } = await api.from('part_import_requests')
    .select('id, part, city, quantity, status, quote_total_fcfa, quote_days, reply')
    .eq('requester_id', userId).order('created_at', { ascending: false }).order('id')
    .range(offset, offset + pageSize);
  if (version !== historyVersion) return;
  if (error) {
    status.textContent = 'Suivi indisponible. Utilisez « Actualiser le suivi ».';
    return;
  }
  items.append(...data.slice(0, pageSize).map(cardFor));
  offset += Math.min(data.length, pageSize);
  more.hidden = data.length <= pageSize;
  status.textContent = offset ? '' : 'Aucune demande envoyée.';
}

function showSession(session) {
  const nextUser = session?.user.id;
  if (userId === nextUser && !login.hidden && !nextUser) return;
  if (userId === nextUser && !history.hidden && nextUser) return;
  if (userId && userId !== nextUser) {
    form.reset();
    selected = undefined;
    requestId = undefined;
    form.elements.part.readOnly = false;
    byId('import-selected').hidden = true;
    feedback();
  }
  userId = nextUser;
  historyVersion++;
  items.replaceChildren();
  login.hidden = Boolean(userId);
  history.hidden = !userId;
  form.hidden = !userId;
  if (userId) loadHistory();
}

async function reveal() {
  panel.hidden = false;
  byId('import-title').focus();
  if (!connecting) {
    feedback('Connexion au service de devis…');
    connecting = client().then(async connection => {
      if (!connection) throw new Error();
      api = connection;
      api.auth.onAuthStateChange((_event, session) => setTimeout(() => showSession(session), 0));
      const { data, error } = await api.auth.getSession();
      if (error) throw error;
      showSession(data.session);
      feedback();
    }).catch(() => {
      connecting = null;
      feedback('Service indisponible. Réessayez en ouvrant la demande.');
    });
  }
  await connecting;
}

export function openImportRequest(part, query = '') {
  selected = part || undefined;
  requestId = undefined;
  const field = form.elements.part;
  field.value = part ? [part.title, part.reference].filter(Boolean).join(' · ') : query.slice(0, 160);
  field.readOnly = Boolean(part);
  const source = byId('import-selected');
  source.textContent = part ? 'Source de la référence · ' + part.marketplace : '';
  source.hidden = !part;
  feedback();
  reveal();
}

byId('import-request-show').addEventListener('click', async () => {
  await reveal();
  if (!history.hidden) byId('import-reload').focus();
});
byId('import-reload').addEventListener('click', () => loadHistory());
more.addEventListener('click', () => loadHistory(true));
byId('import-sign-out').addEventListener('click', async () => {
  const { error } = await api.auth.signOut({ scope: 'local' });
  if (error) feedback('Déconnexion indisponible. Réessayez.');
});

byId('import-auth-mode').addEventListener('click', event => {
  signup = !signup;
  login.elements.password.minLength = signup ? 8 : 0;
  login.elements.password.autocomplete = signup ? 'new-password' : 'current-password';
  byId('import-login-submit').textContent = signup ? 'Créer mon compte' : 'Se connecter';
  event.currentTarget.textContent = signup ? 'J’ai déjà un compte' : 'Créer un compte';
  feedback();
});

login.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = byId('import-login-submit');
  submit.disabled = true;
  feedback('Connexion…');
  const email = login.elements.email.value.trim();
  const password = login.elements.password.value;
  try {
    const { data, error } = signup ? await api.auth.signUp({
      email, password, options: { emailRedirectTo: new URL('pieces-detachees.html?devis=1', location.href).href }
    }) : await api.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === 'email_not_confirmed') {
        feedback('Confirmez votre adresse e-mail pour vous connecter.');
      } else {
        feedback(signup ? 'Inscription indisponible. Si vous avez un compte, essayez de vous connecter.'
          : 'Connexion impossible. Vérifiez vos identifiants.');
      }
      return;
    }
    login.reset();
    feedback(data.session ? '' : 'Consultez votre e-mail pour confirmer votre inscription.');
  } catch {
    feedback('Connexion momentanément indisponible.');
  } finally {
    submit.disabled = false;
  }
});

form.addEventListener('input', () => { requestId = undefined; });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!userId) return;
  const account = userId;
  const fields = form.elements;
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  requestId ??= crypto.randomUUID();
  const id = requestId;
  const payload = {
    id,
    part: fields.part.value.trim(),
    city: fields.city.value.trim(),
    vehicle: fields.vehicle.value.trim() || null,
    quantity: fields.quantity.valueAsNumber,
    notes: fields.notes.value.trim() || null,
    supplier: selected?.marketplace,
    supplier_reference: selected?.supplierReference
  };
  feedback('Envoi de la demande…');
  try {
    const { error } = await api.from('part_import_requests').insert(payload);
    if (account !== userId) return;
    if (error) {
      const { data } = error.code === '23505' ? await api.from('part_import_requests')
        .select('id').eq('id', id).eq('requester_id', userId).maybeSingle() : {};
      if (account !== userId) return;
      if (!data) throw error;
    }
    if (requestId === id) {
      form.reset();
      selected = undefined;
      requestId = undefined;
      fields.part.readOnly = false;
      byId('import-selected').hidden = true;
    }
    feedback('Demande enregistrée. Retrouvez la réponse dans « Mes demandes et devis ».');
    await loadHistory();
  } catch {
    if (account === userId) feedback('La demande n’a pas pu être enregistrée. Vérifiez les champs et réessayez.');
  } finally {
    submit.disabled = false;
  }
});
