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

})();
