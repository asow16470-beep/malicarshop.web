import { amountFormat, fillOptions, formulas, ratingLimit, ratingUnit, uses, vehicles } from './assurance-options.js';

const panel = document.getElementById('insurance-tariffs');
const tab = document.getElementById('insurance-tariffs-tab');
const form = document.getElementById('insurance-tariff-form');
const status = document.getElementById('insurance-tariff-status');
const list = document.getElementById('insurance-tariff-list');
const previous = document.getElementById('insurance-tariff-previous');
const next = document.getElementById('insurance-tariff-next');
const submit = form.querySelector('[type="submit"]');
const pageSize = 12;
const columns = 'id,title,vehicle_type,vehicle_use,formula,rating_min,rating_max,duration_months,total_fcfa,terms,valid_until,active';
const fields = form.elements;
let api;
let account;
let editing;
let offset = 0;
let version = 0;
let saving = false;

function feedback(message = '', error = false) {
  status.textContent = message;
  status.hidden = !message;
  status.toggleAttribute('data-error', error);
}

function syncRating() {
  const vehicle = fields.vehicle_type.value;
  const label = ratingUnit(vehicle);
  document.getElementById('tariff-rating-min').textContent = label + ' min.';
  document.getElementById('tariff-rating-max').textContent = label + ' max.';
  fields.rating_min.max = fields.rating_max.max = ratingLimit(vehicle);
  fields.rating_max.min = fields.rating_min.value || 1;
}

function resetEditor() {
  editing = undefined;
  form.reset();
  fields.duration_months.value = '12';
  submit.textContent = 'Enregistrer le tarif';
  syncRating();
}

export function setInsuranceTariffAccount(connection, userId, profile) {
  const allowed = profile?.status === 'approved' && profile.specialty === 'assurance' && userId;
  tab.hidden = !allowed;
  if (account === (allowed || undefined)) return;
  api = connection;
  account = allowed || undefined;
  ++version;
  saving = false;
  submit.disabled = false;
  offset = 0;
  panel.hidden = true;
  list.replaceChildren();
  previous.hidden = next.hidden = true;
  resetEditor();
  feedback();
}

export function openInsuranceTariffs() {
  if (!account) return;
  panel.hidden = false;
  document.getElementById('insurance-tariffs-title').focus();
  load();
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function cardFor(row) {
  const card = el('article', '', 'pro-card');
  const label = ratingUnit(row.vehicle_type);
  const expired = row.valid_until && row.valid_until < new Date().toISOString().slice(0, 10);
  const publication = row.active ? expired ? 'Expiré' : 'Publié' : 'Non publié';
  card.append(el('h3', row.title),
    el('p', [vehicles[row.vehicle_type], uses[row.vehicle_use], formulas[row.formula]].join(' · ')),
    el('p', label + ' de ' + row.rating_min + ' à ' + row.rating_max + ' · ' + row.duration_months + ' mois'),
    el('strong', amountFormat.format(row.total_fcfa) + ' FCFA · ' + publication));
  const edit = el('button', 'Modifier', 'pro-button');
  edit.type = 'button';
  edit.setAttribute('aria-label', 'Modifier le tarif ' + row.title);
  edit.addEventListener('click', () => {
    editing = row.id;
    for (const field of ['title', 'vehicle_type', 'vehicle_use', 'formula', 'rating_min', 'rating_max',
      'duration_months', 'total_fcfa', 'terms', 'valid_until']) fields[field].value = row[field] ?? '';
    fields.active.checked = row.active;
    submit.textContent = 'Enregistrer les modifications';
    syncRating();
    fields.title.focus();
  });
  card.append(edit);
  return card;
}

async function load(message = '') {
  if (!account) return;
  const current = ++version;
  list.setAttribute('aria-busy', 'true');
  feedback('Chargement des tarifs…');
  const { data, error } = await api.from('insurance_tariffs').select(columns).eq('partner_id', account)
    .order('created_at', { ascending: false }).order('id').range(offset, offset + pageSize);
  if (current !== version) return;
  list.setAttribute('aria-busy', 'false');
  if (error) {
    feedback('Les tarifs n’ont pas pu être chargés. Rouvrez la rubrique pour réessayer.', true);
    return;
  }
  list.replaceChildren(...data.slice(0, pageSize).map(cardFor));
  previous.hidden = offset === 0;
  next.hidden = data.length <= pageSize;
  feedback(message || (data.length ? '' : 'Aucun tarif enregistré.'));
}

fillOptions(form);
resetEditor();
fields.vehicle_type.addEventListener('change', () => {
  fields.rating_min.value = fields.rating_max.value = '';
  syncRating();
});
fields.rating_min.addEventListener('input', syncRating);
document.getElementById('insurance-tariff-new').addEventListener('click', () => {
  resetEditor();
  fields.title.focus();
});
previous.addEventListener('click', () => { offset -= pageSize; load(); });
next.addEventListener('click', () => { offset += pageSize; load(); });

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!account || saving) return;
  saving = true;
  submit.disabled = true;
  const owner = account;
  const id = editing;
  const payload = {
    title: fields.title.value.trim(), vehicle_type: fields.vehicle_type.value, vehicle_use: fields.vehicle_use.value,
    formula: fields.formula.value, rating_min: fields.rating_min.valueAsNumber, rating_max: fields.rating_max.valueAsNumber,
    duration_months: Number(fields.duration_months.value), total_fcfa: fields.total_fcfa.valueAsNumber,
    terms: fields.terms.value.trim() || null, valid_until: fields.valid_until.value || null, active: fields.active.checked
  };
  try {
    const table = api.from('insurance_tariffs');
    const change = id ? table.update(payload).eq('id', id).eq('partner_id', owner) : table.insert(payload);
    const { error } = await change.select('id').single();
    if (owner !== account) return;
    if (error) throw error;
    if (id === editing) resetEditor();
    if (!id) offset = 0;
    await load(payload.active ? 'Tarif enregistré avec publication activée.' : 'Tarif enregistré sans publication.');
  } catch (error) {
    if (owner === account) feedback(error?.code === '23505'
      ? 'Un tarif porte déjà ce nom pour ces critères. Modifiez le tarif existant ou choisissez un autre nom.'
      : 'Enregistrement impossible. Vérifiez les valeurs et le statut de votre profil.', true);
  } finally {
    if (owner === account) {
      saving = false;
      submit.disabled = false;
    }
  }
});
