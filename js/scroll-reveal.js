if ('IntersectionObserver' in window && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const sections = document.querySelectorAll('[data-scroll-reveal]');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('scroll-revealed');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -24px 0px' });

  sections.forEach(section => observer.observe(section));
}
