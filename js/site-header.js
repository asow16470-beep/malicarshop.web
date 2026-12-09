'use strict';

(() => {
  const navigationLinks = Array.from(document.querySelectorAll('.site-header__nav a'));
  const profileLink = document.getElementById('profileOpen');

  function syncHeader() {
    const { hash } = window.location;
    const auth = new URLSearchParams(hash.slice(1));
    const authReturn = auth.has('access_token') && ['signup', 'recovery'].includes(auth.get('type'));
    if (profileLink && (hash === '#profil' || authReturn)) {
      const destination = new URL(profileLink.href);
      if (authReturn) destination.hash = hash;
      location.replace(destination);
      return;
    }

    const activeLink = navigationLinks.find(link => link.hash === hash) || navigationLinks[0];
    navigationLinks.forEach(link => link.removeAttribute('aria-current'));
    activeLink.setAttribute('aria-current', 'location');
  }

  window.addEventListener('hashchange', syncHeader);
  syncHeader();
})();
