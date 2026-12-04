'use strict';

(() => {
  const navigationLinks = Array.from(document.querySelectorAll('.site-header__nav a'));
  const profileLink = document.getElementById('profileOpen');

  profileLink.addEventListener('click', event => event.preventDefault());

  function syncHeader() {
    const { hash } = window.location;
    if (hash === '#profil') {
      profileLink.click();
      return;
    }

    const activeLink = navigationLinks.find(link => link.hash === hash) || navigationLinks[0];
    navigationLinks.forEach(link => link.removeAttribute('aria-current'));
    activeLink.setAttribute('aria-current', 'location');
  }

  window.addEventListener('hashchange', syncHeader);
  syncHeader();
})();
