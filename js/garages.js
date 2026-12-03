'use strict';

(() => {
  const config = {
    url: '',
    // Utiliser la clé publique Supabase du projet.
    publishableKey: '',
    table: 'garages'
  };
  const endpoint = config.url && config.publishableKey
    ? new URL('/rest/v1/' + config.table, config.url)
    : null;
  const headers = {
    apikey: config.publishableKey,
    Authorization: 'Bearer ' + config.publishableKey
  };
  const input = document.getElementById('searchInput');
  const categoryButtons = [...document.querySelectorAll('[data-category]')];
  const heading = document.getElementById('professionalsHeading');
  const list = document.getElementById('professionalsList');
  const empty = document.getElementById('noResults');
  let category = '';
  let loadError = false;
  let professionals = [];

  function createCard(professional) {
    const card = document.createElement('article');
    card.className = 'pro-card';
    const content = document.createElement('div');
    content.className = 'pro-content';

    for (const [tag, value] of [
      ['h3', professional.name],
      ['span', professional.business_type],
      ['p', professional.description],
      ['p', professional.location]
    ]) {
      if (!value) continue;
      const node = document.createElement(tag);
      node.textContent = value;
      if (tag === 'span') node.className = 'tag';
      content.append(node);
    }

    const phone = String(professional.phone ?? '').replace(/[^0-9+]/g, '');
    if (/^\+?\d{5,18}$/.test(phone)) {
      const contact = document.createElement('a');
      contact.className = 'contact-btn';
      contact.href = 'tel:' + phone;
      contact.textContent = 'Contacter';
      content.append(contact);
    }
    card.append(content);
    return card;
  }

  function renderResults() {
    const words = normalizeSearch(input.value).split(' ');
    const matches = professionals.filter(professional => {
      const specialties = Array.isArray(professional.specialties) ? professional.specialties : [];
      const terms = normalizeSearch([
        professional.name, professional.business_type, professional.location, professional.description, ...specialties
      ].join(' '));
      return words.every(word => terms.includes(word)) && terms.includes(normalizeSearch(category));
    });
    list.replaceChildren(...matches.map(createCard));
    empty.hidden = matches.length > 0;
    if (loadError) {
      empty.textContent = 'Impossible de charger les garages actuellement.';
    } else if (!professionals.length) {
      empty.textContent = 'Aucun garage inscrit pour le moment. Les établissements vérifiés apparaîtront ici après leur inscription.';
    } else {
      empty.textContent = 'Aucun professionnel trouvé pour cette recherche.';
    }
  }

  document.querySelector('.garage-search').addEventListener('submit', event => {
    event.preventDefault();
    renderResults();
    heading.focus();
  });
  input.addEventListener('input', renderResults);
  categoryButtons.forEach(button => button.addEventListener('click', () => {
    category = category === button.dataset.category ? '' : button.dataset.category;
    categoryButtons.forEach(choice => {
      const selected = choice.dataset.category === category;
      choice.classList.toggle('active', selected);
      choice.setAttribute('aria-pressed', String(selected));
    });
    renderResults();
    heading.focus();
  }));

  async function loadProfessionals() {
    if (endpoint) {
      const url = new URL(endpoint);
      url.searchParams.set('select', 'name,business_type,location,description,phone,specialties');
      url.searchParams.set('status', 'eq.approved');
      url.searchParams.set('order', 'created_at.desc');
      try {
        const response = await fetch(url, {headers, signal: AbortSignal.timeout(10000)});
        if (!response.ok) throw new Error('Lecture de l’annuaire indisponible');
        professionals = await response.json();
      } catch {
        loadError = true;
      }
    }
    renderResults();
  }

  const registration = document.getElementById('registrationForm');
  const details = document.getElementById('registrationDetails');
  const status = document.getElementById('formMessage');
  const saveButton = document.getElementById('saveRegistration');
  const deleteButton = document.getElementById('deleteRegistration');
  const seller = new URLSearchParams(location.search).get('activite') === 'pieces';
  const draftKey = seller ? 'brouillon:pieces' : 'brouillon:garage';
  const fields = ['etablissement', 'activite', 'lieu', 'description'];
  const statusMessage = message => { status.textContent = message; };

  function restoreDraft() {
    const draft = localData.read(draftKey);
    if (draft) {
      for (const field of fields) registration.elements[field].value = draft[field] ?? '';
      statusMessage('Brouillon retrouvé dans ce navigateur.');
    } else if (seller) {
      registration.elements.activite.value = 'Vendeur de pièces détachées';
    }
    deleteButton.hidden = !draft;
  }

  function openRegistrationFromLink() {
    if (location.hash === '#inscription' || seller) details.open = true;
  }

  if (endpoint) {
    const contact = document.getElementById('registrationContact');
    contact.hidden = false;
    contact.disabled = false;
    saveButton.textContent = 'Envoyer ma demande';
    document.getElementById('registrationNote').textContent = 'Votre demande sera examinée avant publication.';
  }
  restoreDraft();
  openRegistrationFromLink();
  window.addEventListener('hashchange', openRegistrationFromLink);
  saveButton.disabled = false;

  const textFields = [...registration.querySelectorAll('input, textarea')];
  textFields.forEach(field => field.addEventListener('input', () => field.setCustomValidity('')));

  registration.addEventListener('submit', async event => {
    event.preventDefault();
    for (const field of textFields) {
      if (!field.matches(':disabled') && !field.value.trim()) {
        field.setCustomValidity('Renseignez ce champ.');
        field.reportValidity();
        return;
      }
    }
    const data = new FormData(registration);
    const draft = Object.fromEntries(fields.map(field => [field, data.get(field).trim()]));

    if (!endpoint) {
      if (localData.save(draftKey, draft)) {
        deleteButton.hidden = false;
        statusMessage('Brouillon enregistré dans ce navigateur. Aucune demande n’a été envoyée.');
      } else {
        statusMessage('Le brouillon ne peut pas être enregistré dans ce navigateur.');
      }
      return;
    }

    saveButton.disabled = true;
    statusMessage('Envoi en cours…');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {...headers, 'Content-Type':'application/json', Prefer:'return=minimal'},
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          name: draft.etablissement,
          business_type: draft.activite,
          location: draft.lieu,
          description: draft.description,
          owner_name: data.get('responsable').trim(),
          phone: data.get('telephone').trim(),
          status: 'pending'
        })
      });
      if (!response.ok) throw new Error('Envoi indisponible');
      localData.save(draftKey, null);
      registration.reset();
      restoreDraft();
      statusMessage('Votre demande a été envoyée et attend validation.');
    } catch {
      statusMessage('Envoi impossible. Réessayez lorsque la connexion sera rétablie.');
    } finally {
      saveButton.disabled = false;
    }
  });

  deleteButton.addEventListener('click', () => {
    if (!localData.save(draftKey, null)) {
      statusMessage('Le brouillon ne peut pas être supprimé dans ce navigateur.');
      return;
    }
    registration.reset();
    restoreDraft();
    statusMessage('Brouillon supprimé.');
    registration.elements.etablissement.focus();
  });

  loadProfessionals();
})();
