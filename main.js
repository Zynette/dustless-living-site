// Dustless Living: small helpers for the public pages. Every page works without this file.
(() => {
  "use strict";

  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });

  // Phone quick bar: appears once the page's main quote button has scrolled away,
  // and steps aside while someone is typing or using the embedded contact form.
  const bar = document.querySelector("[data-quick-bar]");
  const heroActions = document.querySelector("[data-hero-actions]");
  const contactForm = document.querySelector("[data-contact-form]");
  if (bar && heroActions && "IntersectionObserver" in window) {
    let pastHero = false;
    let typing = false;
    const update = () => {
      const formOpen = Boolean(contactForm && contactForm.open);
      bar.classList.toggle("is-on", pastHero && !typing && !formOpen);
    };
    new IntersectionObserver(([entry]) => {
      pastHero = !entry.isIntersecting && entry.boundingClientRect.top < 0;
      update();
    }).observe(heroActions);
    const isField = (el) => Boolean(el && el.matches && el.matches("input,select,textarea,iframe"));
    document.addEventListener("focusin", (event) => { typing = isField(event.target); update(); });
    document.addEventListener("focusout", () => { typing = false; update(); });
    if (contactForm) contactForm.addEventListener("toggle", update);
  }

  // The Zoho contact form loads only when someone opens it.
  if (contactForm) {
    contactForm.addEventListener("toggle", () => {
      const frame = contactForm.querySelector("iframe[data-src]");
      if (!contactForm.open || !frame) return;
      frame.src = frame.dataset.src;
      frame.removeAttribute("data-src");
      frame.hidden = false;
    });
  }
})();
