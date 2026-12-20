const rail = document.getElementById('services-defilants');
const previous = document.querySelector('[data-services-precedents]');
const next = document.querySelector('[data-services-suivants]');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const scrollKey = 'malicarshop:services-scroll';

function updateButtons() {
  previous.disabled = rail.scrollLeft <= 2;
  next.disabled = rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 2;
}

function move(direction) {
  const step = rail.querySelector('.service').getBoundingClientRect().width
    + Number.parseFloat(getComputedStyle(rail.firstElementChild).columnGap || 0);
  rail.scrollBy({ left: direction * step, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

previous.addEventListener('click', () => move(-1));
next.addEventListener('click', () => move(1));
rail.addEventListener('scroll', updateButtons, { passive: true });
new ResizeObserver(updateButtons).observe(rail);
rail.addEventListener('keydown', event => {
  if (event.target !== rail || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  move(event.key === 'ArrowLeft' ? -1 : 1);
});

let drag;
let cancelClick = false;
rail.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  cancelClick = false;
  drag = { id: event.pointerId, x: event.clientX, start: rail.scrollLeft, moving: false };
});
rail.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  if (!(event.buttons & 1)) {
    stopDrag(event);
    return;
  }
  const distance = event.clientX - drag.x;
  if (!drag.moving && Math.abs(distance) < 8) return;
  if (!drag.moving) {
    drag.moving = true;
    rail.setPointerCapture(event.pointerId);
    rail.classList.add('is-dragging');
  }
  rail.scrollLeft = drag.start - distance;
});
function stopDrag(event) {
  if (!drag || event.pointerId !== drag.id) return;
  cancelClick = drag.moving;
  drag = null;
  rail.classList.remove('is-dragging');
  updateButtons();
}
rail.addEventListener('pointerup', stopDrag);
rail.addEventListener('pointercancel', stopDrag);
rail.addEventListener('lostpointercapture', stopDrag);
rail.addEventListener('dragstart', event => event.preventDefault());
rail.addEventListener('click', event => {
  if (!cancelClick || event.detail === 0) return;
  cancelClick = false;
  event.preventDefault();
  event.stopPropagation();
}, true);

try {
  const savedScroll = Number(sessionStorage.getItem(scrollKey));
  if (Number.isFinite(savedScroll) && savedScroll > 0) {
    rail.scrollTo({ left: savedScroll, behavior: 'instant' });
  }
} catch {
  // Le carrousel reste utilisable si le stockage de session est bloqué.
}
window.addEventListener('pagehide', () => {
  try {
    sessionStorage.setItem(scrollKey, String(rail.scrollLeft));
  } catch {
    // La navigation n’a pas besoin du stockage.
  }
});
updateButtons();
