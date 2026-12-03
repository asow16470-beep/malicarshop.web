'use strict';

(() => {
  const searchForm = document.querySelector('[data-directory-search]');
  const input = searchForm.querySelector('input');
  const cards = [...document.querySelectorAll('[data-search-card]')].map(element => ({
    element,
    heading: normalizeSearch(element.querySelector('h3').textContent),
    content: normalizeSearch(element.textContent),
    specialties: normalizeSearch(element.dataset.specialties ?? '')
  }));
  const heading = document.querySelector('[data-directory-heading]');
  const count = document.querySelector('[data-directory-count]');
  const categoryButtons = [...document.querySelectorAll('[data-specialty]')];
  let category = '';

  function render() {
    const words = normalizeSearch(input.value).split(' ');
    let total = 0;
    for (const {element, heading, content, specialties} of cards) {
      const matches = (!category || specialties.includes(category)) &&
        words.every(word => heading.includes(word) || content.includes(word) || specialties.includes(word));
      element.hidden = !matches;
      if (matches) total++;
    }
    count.textContent = total
      ? total + (total === 1 ? ' résultat.' : ' résultats.')
      : 'Aucun résultat pour cette recherche.';
  }

  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    render();
    heading.focus();
  });
  searchForm.addEventListener('reset', event => {
    event.preventDefault();
    input.value = '';
    render();
  });
  input.addEventListener('input', render);
  categoryButtons.forEach(button => button.addEventListener('click', () => {
    category = normalizeSearch(button.dataset.specialty);
    for (const choice of categoryButtons) {
      choice.setAttribute('aria-pressed', String(choice === button));
    }
    render();
    heading.focus();
  }));
  render();

  const registration = document.getElementById('registrationForm');
  if (!registration) return;
  const details = document.getElementById('registrationDetails');
  const status = document.getElementById('formMessage');
  const saveButton = document.getElementById('saveRegistration');
  const deleteButton = document.getElementById('deleteRegistration');
  const isPartSeller = new URLSearchParams(location.search).get('activite') === 'pieces';
  const key = isPartSeller ? 'brouillon:pieces' : 'brouillon:garage';

  function displayStatus(message) {
    status.textContent = message;
    status.hidden = false;
  }

  function restoreDraft() {
    const draft = localData.read(key);
    if (draft) {
      for (const field of ['etablissement', 'activite', 'lieu', 'description']) {
        registration.elements[field].value = draft[field] ?? '';
      }
      displayStatus('Brouillon retrouvé dans ce navigateur.');
    } else if (isPartSeller) {
      registration.elements.activite.value = 'Vendeur de pièces détachées';
    }
    deleteButton.hidden = !draft;
  }

  function openRegistrationFromLink() {
    if (location.hash === '#inscription' || isPartSeller) details.open = true;
  }

  saveButton.disabled = false;
  openRegistrationFromLink();
  restoreDraft();
  window.addEventListener('hashchange', openRegistrationFromLink);

  for (const field of ['etablissement', 'lieu', 'description']) {
    registration.elements[field].addEventListener('input', () => registration.elements[field].setCustomValidity(''));
  }

  registration.addEventListener('submit', event => {
    event.preventDefault();
    const draft = Object.fromEntries([...new FormData(registration)].map(([key, value]) => [key, value.trim()]));
    for (const field of ['etablissement', 'lieu', 'description']) {
      if (!draft[field]) {
        registration.elements[field].setCustomValidity('Renseignez ce champ.');
        registration.elements[field].reportValidity();
        return;
      }
    }
    if (localData.save(key, draft)) {
      deleteButton.hidden = false;
      displayStatus('Brouillon enregistré dans ce navigateur.');
    } else {
      displayStatus('Le brouillon ne peut pas être enregistré dans ce navigateur.');
    }
  });

  deleteButton.addEventListener('click', () => {
    if (!localData.save(key, null)) {
      displayStatus('Le brouillon ne peut pas être supprimé dans ce navigateur.');
      return;
    }
    registration.reset();
    restoreDraft();
    displayStatus('Brouillon supprimé.');
    registration.elements.etablissement.focus();
  });
})();
