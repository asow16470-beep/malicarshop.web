if ('IntersectionObserver' in window && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const sections = document.querySelectorAll(
    '.home-guides__heading, .home-guide, .home-footer, .home-footer__top, .home-footer .mcs-social-footer__inner'
  );
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('home-reveal');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.14 });

  sections.forEach(section => observer.observe(section));
}
