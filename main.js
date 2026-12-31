// main.js
// Dustless Living - Marketing Site + Portal

(() => {
  const body = document.body;

  // Maps load only when someone gets near them, to keep pages light on phones
  const MAPBOX_TOKEN =
    "pk.eyJ1IjoienluZXR0ZSIsImEiOiJjbWo3cWg2cWowMWphM2pxMDlsbGF6eHNkIn0.q2gsEknPoRMoJkUvZD0g3A";
  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.append(script);
    });
  window.whenMapIsNear = (el, showMap) => {
    if (!el) return;
    const base = "https://api.mapbox.com/mapbox-gl-js/v2.15.0/mapbox-gl";
    const observer = new IntersectionObserver(
      async (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        try {
          const styles = document.createElement("link");
          styles.rel = "stylesheet";
          styles.href = `${base}.css`;
          document.head.append(styles);
          await loadScript(`${base}.js`);
          showMap();
        } catch (err) {
          console.warn("The map is not available:", err);
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
  };

  // ===============================
  // 1. Navigation & Smooth Scroll
  // ===============================

  const clearHash = () => {
    if (window.history?.replaceState) {
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.replaceState(null, "", cleanUrl);
    } else {
      window.location.hash = "";
    }
  };

  const setBookingOpen = (isOpen) => {
    body.classList.toggle("booking-open", isOpen);
    if (!isOpen) {
      clearHash();
    }
  };

  function scrollToSection(id, { updateHash = true } = {}) {
    const el = document.getElementById(id);
    if (!el) {
      if (updateHash) {
        window.location.href = `index.html#${id}`;
      }
      return;
    }
    if (updateHash) {
      if (window.history?.replaceState) {
        window.history.replaceState(null, "", `#${id}`);
      } else {
        window.location.hash = id;
      }
    } else {
      clearHash();
    }
    const scrollToTarget = () => {
      const headerOffset = 80;
      const y = el.getBoundingClientRect().top + window.scrollY - headerOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
    };
    if (window.matchMedia("(max-width: 768px)").matches) {
      const isHiddenDesktopSection = el.classList.contains("desktop-only");
      if (isHiddenDesktopSection) {
        document
          .querySelectorAll(".desktop-only.mobile-reveal")
          .forEach((section) => section.classList.remove("mobile-reveal"));
        el.classList.add("mobile-reveal");
      }
      requestAnimationFrame(() => requestAnimationFrame(scrollToTarget));
      if (typeof window.resizeContactMap === "function") {
        if (el.id === "serviceArea" || el.querySelector("#contactMap")) {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => window.resizeContactMap())
          );
        }
      }
      return;
    }
    scrollToTarget();
  }
  window.scrollToSection = scrollToSection;
  window.scrollToSectionNoHash = (id) =>
    scrollToSection(id, { updateHash: false });

  const handleTargetScroll = (trigger, targetId) => {
    if (!targetId) return;
    if (targetId === "bookingForm") {
      setBookingOpen(true);
    } else {
      setBookingOpen(false);
    }
    scrollToSection(targetId, { updateHash: false });
  };

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-scroll-target], a[href^=\"#\"]");
    if (!trigger) return;
    const dataTarget = trigger.getAttribute("data-scroll-target");
    const href = trigger.getAttribute("href");
    if (!dataTarget && href === "#") return;
    const targetId =
      dataTarget || (href && href.startsWith("#") ? href.slice(1) : "");
    if (!targetId) return;
    event.preventDefault();
    handleTargetScroll(trigger, targetId);
  });

  if (window.location.hash) {
    const initialTarget = window.location.hash.slice(1);
    if (initialTarget) {
      handleTargetScroll(document.body, initialTarget);
    }
  }

  const burger = document.getElementById("burger");
  const navMobile = document.getElementById("navMobile");
  const navClose = document.getElementById("navClose");

  const setNavState = (open) => {
    if (!navMobile) return;
    navMobile.classList.toggle("open", open);
    navMobile.setAttribute("aria-hidden", open ? "false" : "true");
    if (burger) burger.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("nav-open", open);
  };

  if (navMobile && !navMobile.classList.contains("open")) {
    navMobile.setAttribute("aria-hidden", "true");
  }

  if (burger && navMobile) {
    burger.addEventListener("click", () => {
      const isOpen = navMobile.classList.contains("open");
      setNavState(!isOpen);
    });
  }

  if (navClose) {
    navClose.addEventListener("click", () => setNavState(false));
  }

  if (navMobile) {
    navMobile.addEventListener("click", (event) => {
      if (event.target === navMobile) setNavState(false);
    });
  }

  document.querySelectorAll(".nav a, .nav-mobile a").forEach((link) => {
    link.addEventListener("click", (e) => {
      const href = link.getAttribute("href");
      if (href && href.startsWith("#")) {
        e.preventDefault();
        const id = href.substring(1);
        scrollToSection(id);
        if (navMobile) setNavState(false);
      } else if (navMobile && link.closest(".nav-mobile")) {
        setNavState(false);
      }
    });
  });

  // Hero video polish (light motion backdrop)
  const heroVideo = document.querySelector("[data-hero-video]");
  if (heroVideo) {
    const setHeroPlayback = () => {
      heroVideo.defaultPlaybackRate = 0.55;
      heroVideo.playbackRate = 0.55;
    };
    ["loadedmetadata", "loadeddata", "play"].forEach((evt) =>
      heroVideo.addEventListener(evt, setHeroPlayback, { passive: true })
    );
    setHeroPlayback();
  }

  // ===============================
  // 2. Visual Polish (Particles, Reveal, Parallax)
  // ===============================

  const particlesLayer = document.getElementById("particlesLayer");

  // Soft floating dust particles
  const createParticle = () => {
    if (!particlesLayer) return;
    const p = document.createElement("div");
    p.className = "particle";
    const size = Math.random() * 3 + 2;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.left = `${Math.random() * 100}%`;
    p.style.bottom = `-20px`;
    p.style.animationDuration = `${12 + Math.random() * 10}s`;
    p.style.opacity = `${0.15 + Math.random() * 0.4}`;
    particlesLayer.appendChild(p);
    setTimeout(() => p.remove(), 20000);
  };

  if (particlesLayer) {
    for (let i = 0; i < 12; i++) createParticle();
    setInterval(createParticle, 1600);
  }

  // Reveal animation handling so sections are visible once in view
  const revealElements = document.querySelectorAll("[data-reveal], .reveal");
  if (revealElements.length) {
    const markVisible = (el) => {
      if (!el.classList.contains("visible")) {
        requestAnimationFrame(() => el.classList.add("visible"));
      }
    };

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              markVisible(entry.target);
              observer.unobserve(entry.target);
            }
          });
        },
        {
          threshold: 0.15,
          rootMargin: "0px 0px -10% 0px",
        }
      );
      revealElements.forEach((el) => observer.observe(el));
    } else {
      revealElements.forEach(markVisible);
    }

    window.addEventListener("load", () => {
      revealElements.forEach(markVisible);
    });
  }

  // Soft parallax on elements marked with data-parallax
  const parallaxItems = document.querySelectorAll("[data-parallax]");
  if (parallaxItems.length) {
    let ticking = false;

    const updateParallax = () => {
      parallaxItems.forEach((item) => {
        const rect = item.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const viewportCenter = window.innerHeight / 2;
        const distance = (center - viewportCenter) / window.innerHeight;
        const clamped = Math.max(Math.min(distance, 0.4), -0.4);
        item.style.setProperty("--parallax-offset", clamped.toFixed(3));
      });
      ticking = false;
    };

    const requestParallaxUpdate = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateParallax);
        ticking = true;
      }
    };

    updateParallax();
    window.addEventListener("scroll", requestParallaxUpdate, { passive: true });
    window.addEventListener("resize", requestParallaxUpdate);
  }

  // Hero background parallax
  const heroSection = document.querySelector(".hero");
  const heroVideoBg = document.querySelector(".hero-background-video");
  if (heroSection && heroVideoBg) {
    let heroTicking = false;
    const updateHeroParallax = () => {
      const rect = heroSection.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 1;
      const progress = rect.top / viewportHeight;
      const offset = Math.max(Math.min(progress * 20, 12), -12);
      heroVideoBg.style.setProperty("--hero-parallax", `${offset.toFixed(2)}px`);
      heroTicking = false;
    };

    const requestHeroUpdate = () => {
      if (!heroTicking) {
        heroTicking = true;
        window.requestAnimationFrame(updateHeroParallax);
      }
    };

    updateHeroParallax();
    window.addEventListener("scroll", requestHeroUpdate, { passive: true });
    window.addEventListener("resize", requestHeroUpdate);
  }

  // Scroll motion utility
  const scrollMotionEls = document.querySelectorAll(".scroll-motion");
  if (scrollMotionEls.length) {
    let scrollMotionTicking = false;

    const updateScrollMotion = () => {
      scrollMotionEls.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const viewportHeight = window.innerHeight || 1;
        const center = rect.top + rect.height / 2;
        const distance = (center - viewportHeight / 2) / viewportHeight;
        const offset = Math.max(Math.min(distance * 30, 12), -12);
        el.style.setProperty("--scroll-motion", `${offset.toFixed(2)}px`);
      });
      scrollMotionTicking = false;
    };

    const requestScrollMotionUpdate = () => {
      if (!scrollMotionTicking) {
        scrollMotionTicking = true;
        window.requestAnimationFrame(updateScrollMotion);
      }
    };

    updateScrollMotion();
    window.addEventListener("scroll", requestScrollMotionUpdate, {
      passive: true,
    });
    window.addEventListener("resize", requestScrollMotionUpdate);
  }

  // ===============================
  // 3. Theme Toggle (Light / Dark)
  // ===============================

  const THEME_STORAGE_KEY = "dustless_theme";
  const themeToggle = document.getElementById("themeToggle");

  const storage = {
    get() {
      try {
        return localStorage.getItem(THEME_STORAGE_KEY);
      } catch (err) {
        console.warn("Theme storage unavailable", err);
        return null;
      }
    },
    set(value) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, value);
      } catch {
        /* ignore */
      }
    },
    remove() {
      try {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } catch {
        /* ignore */
      }
    },
  };

  let currentTheme = null;

  const applyTheme = (mode) => {
    currentTheme = mode === "dark" ? "dark" : "light";
    body.classList.toggle("dark", currentTheme === "dark");
    if (themeToggle) {
      themeToggle.setAttribute("aria-pressed", currentTheme === "dark");
    }
  };

  applyTheme("light");
  storage.remove();

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const nextTheme = currentTheme === "dark" ? "light" : "dark";
      applyTheme(nextTheme);
      storage.set(nextTheme);
    });
  }


  // ===============================
  // 4. Chat Widget Toggle
  // ===============================

  const chatbot = document.getElementById("chatbot");
  const chatbotWindow = document.getElementById("chatbotWindow");
  const chatbotToggleBtn = document.getElementById("chatbotToggle");

  const setChatbotState = (open) => {
    if (!chatbot) return;
    chatbot.classList.toggle("open", open);
    if (chatbotWindow) {
      chatbotWindow.setAttribute("aria-hidden", open ? "false" : "true");
    }
    if (chatbotToggleBtn) {
      chatbotToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
  };

  const handleChatToggle = (forceState) => {
    if (!chatbot) return;
    const open =
      typeof forceState === "boolean"
        ? forceState
        : !chatbot.classList.contains("open");
    setChatbotState(open);
  };

  window.toggleChatbot = handleChatToggle;

  if (chatbotToggleBtn) {
    chatbotToggleBtn.addEventListener("click", () => handleChatToggle());
  }

  // ===============================
  // 5. Service Details Modal
  // ===============================

  const serviceDetails = {
    residential: {
      title: "Residential Cleaning",
      intro:
        "Weekly, every two weeks, monthly or one time, for homes that are lived in.",
      subcopy:
        "We bring the supplies and equipment, including a vacuum and mop.",
      bullets: [
        "Beds made and play areas tidied as requested",
        "Kitchen counters, sink, stovetop and appliance fronts",
        "Toilet, sink, tub or shower, and mirrors",
        "Dusting, vacuuming and mopping",
      ],
      note: "Have products you prefer? Tell us before the visit.",
      bestFor: "busy households",
      typicalTime: "2–4 hrs",
    },
    commercial: {
      title: "Commercial & Studio Care",
      intro:
        "After-hours or early-morning cleaning for small offices, studios and shops.",
      subcopy:
        "Tell us the type of space, the size and how often you need it.",
      bullets: [
        "Reception, display, and waiting areas reset and polished",
        "Washrooms cleaned and restocked with your supplies",
        "Floors, mirrors, and touchpoints cleaned",
        "Back-of-house areas tidied for a smooth open",
      ],
      note: "Need retail folding or inventory notes? Add them to your visit notes.",
      bestFor: "small teams & studios",
      typicalTime: "1.5–3 hrs",
    },
    deep: {
      title: "Deep Cleaning Reset",
      intro:
        "A detailed clean that lifts buildup, polishes fixtures, and reaches what routine visits miss.",
      subcopy:
        "We recommend it for your first visit, and each time if you book monthly.",
      bullets: [
        "Stove, hood, backsplash, and kitchen finishes degreased",
        "Grout, fixtures, glass, and chrome detailed by hand",
        "Doors, trim, vents, and baseboards wiped clean",
        "Inside the fridge or oven, quoted separately",
      ],
      note: "Some stains and mineral marks are permanent. We’ll tell you when we think that’s the case.",
      bestFor: "seasonal deep resets",
      typicalTime: "3–5 hrs",
    },
    move: {
      title: "Move-In / Move-Out",
      intro:
        "A deep clean of an empty or nearly empty home before the keys change hands.",
      subcopy:
        "For renters, landlords and sellers.",
      bullets: [
        "Kitchen, bathrooms, baseboards and trim",
        "Inside cabinets, closets, fridge and oven, if they’re in your quote",
        "Walls, trim, switches, and vents dusted or spot-cleaned",
        "Floors vacuumed and mopped",
      ],
      note: "Need help with a key handoff? Add it to your notes.",
      bestFor: "transitions & staging",
      typicalTime: "4–6 hrs",
    },
    airbnb: {
      title: "Airbnb / Short-Term Rental",
      intro:
        "Turnovers between guest stays, depending on timing.",
      subcopy:
        "For hosts who need the place ready for the next guest.",
      bullets: [
        "Kitchen and bathroom cleaned between guests",
        "Beds made, linens refreshed, and surfaces reset",
        "Floors vacuumed and mopped",
        "A final check before the next arrival",
      ],
      note: "Share check-in windows and host notes so we can plan around them.",
      bestFor: "short-term rentals",
      typicalTime: "1–2.5 hrs",
    },
    addons: {
      title: "Add-Ons & Specialty Care",
      intro:
        "Add these to any visit. Each one is listed in your quote.",
      subcopy:
        "Tick what you need in the SmartQuote form.",
      bullets: [
        "Steam on grout and tile, where the surface allows it",
        "Inside the fridge, oven and cabinets",
        "Fragrance-free products on request",
      ],
      note: "Don’t see what you need? Ask us in your notes.",
      bestFor: "targeted refreshes",
      typicalTime: "0.5–2 hrs per add-on",
    },
  };

  const serviceModal = document.getElementById("serviceModal");
  const serviceModalContent = document.getElementById("serviceModalContent");

  const openServiceModal = (key) => {
    if (!serviceModal || !serviceModalContent) return;
    const service = serviceDetails[key];
    if (!service) return;

    const bulletsMarkup = service.bullets
      ? `<ul class="modal-list">${service.bullets
          .map((item) => `<li>${item}</li>`)
          .join("")}</ul>`
      : "";

    const metaLines = [];
    if (service.bestFor) {
      metaLines.push(
        `<p class="modal-meta-line"><span class="modal-meta-label">Best for:</span> ${service.bestFor}</p>`
      );
    }
    if (service.typicalTime) {
      metaLines.push(
        `<p class="modal-meta-line"><span class="modal-meta-label">Typical time:</span> ${service.typicalTime}</p>`
      );
    }
    const metaMarkup = metaLines.length
      ? `<div class="modal-meta">${metaLines.join("")}</div>`
      : "";

    serviceModalContent.innerHTML = `
      <h3>${service.title}</h3>
      ${metaMarkup}
      <p>${service.intro}</p>
      ${service.subcopy ? `<p class="muted">${service.subcopy}</p>` : ""}
      ${bulletsMarkup}
      ${service.note ? `<p class="modal-note">${service.note}</p>` : ""}
      <a class="btn btn-primary" href="quote.html?service=${key}" data-quote-service="${key}">Get My Free Quote</a>
    `;

    serviceModal.classList.add("is-visible");
    serviceModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  };

  const closeServiceModal = () => {
    if (!serviceModal) return;
    serviceModal.classList.remove("is-visible");
    serviceModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
  };

  // "Get My Free Quote" in a service pop-up opens the form with that service
  // already chosen
  const quoteChoices = {
    residential: { serviceType: "Regular cleaning" },
    commercial: { homeType: "Office", serviceType: "Regular cleaning" },
    deep: { serviceType: "Deep clean" },
    move: { serviceType: "Move-in / move-out" },
    airbnb: { serviceType: "Airbnb" },
  };
  const chooseQuoteService = (key) => {
    if (!Object.hasOwn(quoteChoices, key || "")) return;
    Object.entries(quoteChoices[key]).forEach(([name, value]) => {
      const choice = document.querySelector(
        `#smartquoteForm input[name="${name}"][value="${value}"]`
      );
      if (!choice) return;
      choice.checked = true;
      choice.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  chooseQuoteService(new URLSearchParams(window.location.search).get("service"));
  serviceModalContent?.addEventListener("click", (event) => {
    const link = event.target.closest("[data-quote-service]");
    if (!link || !document.getElementById("smartquoteForm")) return;
    event.preventDefault();
    closeServiceModal();
    chooseQuoteService(link.dataset.quoteService);
    handleTargetScroll(link, "bookingForm");
  });

  window.openServiceModal = openServiceModal;
  window.closeServiceModal = closeServiceModal;

  if (serviceModal) {
    serviceModal.addEventListener("click", (event) => {
      if (event.target === serviceModal) {
        closeServiceModal();
      }
    });
  }

  // ===============================
  // 7. Client reviews
  // ===============================

  const testimonialsData = [
    {
      text:
        "I was overwhelmed by the renovation mess and embarrassed to show anyone. [Dustless Living] made it easy and didn’t judge.",
      name: "Alyssa, West Harbour (Hamilton)",
      service: "3-bedroom condo · Deep Clean Reset + Laundry Fold",
    },
    {
      text:
        "We were exhausted with the twins. She handled the bathrooms and floors so I could breathe again.",
      name: "Priya, Orchard Community (Burlington)",
      service: "Townhome · Maintenance Cleaning",
    },
    {
      text:
        "I was behind on everything and didn’t know where to start. She reset the loft without making me feel messy.",
      name: "Marcus, Locke Street (Hamilton)",
      service: "Loft space · Artful Reset",
    },
    {
      text:
        "We were under a deadline moving Mom in. She handled the deep clean so we could focus on the move.",
      name: "Danielle, Waterdown",
      service: "Bungalow · Pre-move Deep Clean",
    },
    {
      text:
        "Turnovers are tight and I don’t have time to redo anything. She gets it guest-ready without stress.",
      name: "Emily, Downtown Burlington Host",
      service: "Airbnb studio · Weekly Turnover",
    },
    {
      text:
        "We have pet fur everywhere and it was getting embarrassing. She got it under control fast.",
      name: "Sam & Jordan, Stoney Creek",
      service: "Split-level home · Pet-hair Focus Clean",
    },
    {
      text:
        "After ER shifts, I’m spent. Coming home to a clean kitchen is real relief.",
      name: "Dr. Nguyen, Crown Point (Hamilton)",
      service: "Detached home · Weekly Reset",
    },
    {
      text:
        "Guests were arriving fast and I was stressed. She handled the condo before they got here.",
      name: "Colin, Lakeshore Rd. (Burlington)",
      service: "Lakeshore condo · Seasonal Refresh",
    },
    {
      text:
        "I needed a discreet evening clean before client meetings. She handled it without disrupting our work.",
      name: "Rachel, Gore Park (Hamilton)",
      service: "Law office · After-hours Care",
    },
    {
      text:
        "After big family dinners we’re wiped out. She resets the house so we can rest the next day.",
      name: "The Martins, Ancaster",
      service: "Family home · Post-event Reset",
    },
    {
      text:
        "I was anxious about products with our baby. She checked labels before touching the nursery.",
      name: "Lina, Aldershot (Burlington)",
      service: "Semi-detached · Fragrance-free Clean",
    },
    {
      text:
        "My studio gets sweaty and I was stressed before classes. She handled floors and props without harsh smells.",
      name: "Jess, James North (Hamilton)",
      service: "Pilates studio · Nightly Studio Reset",
    },
    {
      text:
        "Move-out was a deadline and I was exhausted. She handled my daughter’s rental without the drama.",
      name: "Sandra, Westdale (Hamilton)",
      service: "Student rental · Move-out Detail",
    },
    {
      text:
        "After events the shop is a mess and we’re on the clock. She resets it before opening.",
      name: "Omar, Village Square (Burlington)",
      service: "Retail shop · After-hours Reset",
    },
    {
      text:
        "Client visits pop up fast and the studio gets chaotic. She resets it so we’re ready.",
      name: "Nadia, King Street (Hamilton)",
      service: "Creative agency · Commercial Reset",
    },
    {
      text:
        "By Friday I don’t want to think about chores. She keeps the bungalow in shape and even flags little issues.",
      name: "Graham, Mount Hope (Hamilton)",
      service: "Bungalow · Weekly Maintenance Clean",
    },
  ];

  const testimonialCard = document.getElementById("testimonialCard");
  const testimonialTextEl = document.getElementById("testimonialText");
  const testimonialNameEl = document.getElementById("testimonialName");
  const testimonialServiceEl = document.getElementById("testimonialService");
  const testimonialLocationEl = document.getElementById("testimonialLocation");
  const testimonialDotsEl = document.getElementById("testimonialDots");

  if (testimonialCard && testimonialDotsEl) {
    const block = testimonialCard.parentElement;
    let testimonialIndex = 0;
    let testimonialTimer = null;

    const renderTestimonial = (index) => {
      const item = testimonialsData[index];
      const [namePart, ...locationParts] = item.name.split(",");
      testimonialTextEl.textContent = `“${item.text}”`;
      testimonialNameEl.textContent = namePart.trim();
      testimonialLocationEl.textContent = locationParts.join(",").trim();
      testimonialServiceEl.textContent = item.service;
      [...testimonialDotsEl.children].forEach((dot, dotIndex) => {
        dot.classList.toggle("active", dotIndex === index);
        dot.setAttribute("aria-current", dotIndex === index ? "true" : "false");
      });
      testimonialIndex = index;
    };

    const stopTestimonials = () => window.clearInterval(testimonialTimer);
    const startTestimonials = () => {
      stopTestimonials();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      testimonialTimer = window.setInterval(() => {
        renderTestimonial((testimonialIndex + 1) % testimonialsData.length);
      }, 6000);
    };

    testimonialsData.forEach((_, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute(
        "aria-label",
        `Show review ${idx + 1} of ${testimonialsData.length}`
      );
      dot.addEventListener("click", () => renderTestimonial(idx));
      testimonialDotsEl.appendChild(dot);
    });

    // Hold still while someone is reading or choosing a review
    block.addEventListener("pointerenter", stopTestimonials);
    block.addEventListener("pointerleave", startTestimonials);
    block.addEventListener("focusin", stopTestimonials);
    block.addEventListener("focusout", startTestimonials);

    renderTestimonial(0);
    startTestimonials();
  }

  // ===============================
  // 8. Accordion controls
  // ===============================

  const accordions = document.querySelectorAll("[data-accordion]");
  accordions.forEach((accordion, accordionIndex) => {
    const accordionId = accordion.getAttribute("id") || `accordion-${accordionIndex + 1}`;
    const accordionItems = accordion.querySelectorAll(".accordion-item");
    accordionItems.forEach((item, itemIndex) => {
      const header = item.querySelector(".accordion-header");
      const body = item.querySelector(".accordion-body");
      if (!header || !body) return;
      if (!body.id) {
        body.id = `${accordionId}-item-${itemIndex + 1}`;
      }
      header.setAttribute("type", "button");
      header.setAttribute("aria-controls", body.id);
      header.setAttribute("aria-expanded", item.classList.contains("open") ? "true" : "false");
      body.setAttribute("role", "region");
      body.setAttribute("aria-hidden", item.classList.contains("open") ? "false" : "true");
    });

    accordion.addEventListener("click", (event) => {
      const header = event.target.closest(".accordion-header");
      if (!header) return;
      const item = header.closest(".accordion-item");
      if (!item) return;

      const isOpen = item.classList.contains("open");
      accordion
        .querySelectorAll(".accordion-item.open")
        .forEach((openItem) => {
          if (openItem !== item) openItem.classList.remove("open");
        });

      item.classList.toggle("open", !isOpen);
      accordionItems.forEach((accordionItem) => {
        const itemHeader = accordionItem.querySelector(".accordion-header");
        const itemBody = accordionItem.querySelector(".accordion-body");
        const isItemOpen = accordionItem.classList.contains("open");
        if (itemHeader) {
          itemHeader.setAttribute("aria-expanded", isItemOpen ? "true" : "false");
        }
        if (itemBody) {
          itemBody.setAttribute("aria-hidden", isItemOpen ? "false" : "true");
        }
      });
    });
  });

  // ===============================
  // Visit dropdown controls
  // ===============================

  const visitDetails = document.querySelectorAll(
    ".standard-visit-grid details[data-visit-card]"
  );

  if (visitDetails.length) {
    visitDetails.forEach((detail) => {
      detail.addEventListener("toggle", () => {
        if (!detail.open) return;
        visitDetails.forEach((other) => {
          if (other !== detail && other.open) {
            other.removeAttribute("open");
          }
        });
      });
    });
  }

  // ===============================
  // 8. SmartQuote wizard
  // ===============================

  const FORM_ENDPOINT = "https://formspree.io/f/xlgdjnzn";
    const wizardForm = document.getElementById("smartquoteForm");
    if (wizardForm) {
      const steps = Array.from(wizardForm.querySelectorAll(".wizard-step"));
      const progressFill = document.getElementById("wizardProgressFill");
      const stepLabel = document.getElementById("wizardStepLabel");
    const stepTitle = document.getElementById("wizardStepTitle");
    const backBtn = document.getElementById("wizardBackBtn");
    const nextBtn = document.getElementById("wizardNextBtn");
    const thankYouCard = document.getElementById("smartquoteThankYou");
    const summaryTarget = document.getElementById("smartquoteSummary");
    const errorTarget = document.getElementById("smartquoteError");
    const contactPreferenceInputs = Array.from(
      wizardForm.querySelectorAll('input[name="contactPreference"]')
    );
    const termsAgree = wizardForm.querySelector("#termsAgree");
    const termsAgreeError = document.getElementById("termsAgreeError");
    const privacyConsent = wizardForm.querySelector("#privacyConsent");
    const privacyConsentError = document.getElementById("privacyConsentError");

    if (steps.length) {
      const defaultNextLabel =
        nextBtn?.textContent?.trim() || "Next";
      let currentStepIndex = -1;
      let hasSubmitted = false;
      let isSubmitting = false;
      let isEditing = false;

      const formatDateValue = (value) => {
        if (!value) return "";
        // Without a time, the date is read as UTC and lands a day early here
        const parsed = new Date(`${value}T00:00`);
        if (Number.isNaN(parsed.getTime())) {
          return value;
        }
        return parsed.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
      };

      const setError = (message) => {
        if (!errorTarget) return;
        errorTarget.textContent = message || "";
      };

      const setTermsError = (message) => {
        if (!termsAgreeError) return;
        termsAgreeError.textContent = message || "";
        const field = termsAgreeError.closest(".field");
        if (field) {
          field.classList.toggle("has-error", Boolean(message));
        }
        if (termsAgree) {
          termsAgree.setAttribute("aria-invalid", message ? "true" : "false");
        }
      };

      const isTermsAccepted = () => !termsAgree || termsAgree.checked;

      const setPrivacyError = (message) => {
        if (!privacyConsentError) return;
        privacyConsentError.textContent = message || "";
        const field = privacyConsentError.closest(".field");
        if (field) {
          field.classList.toggle("has-error", Boolean(message));
        }
        if (privacyConsent) {
          privacyConsent.setAttribute("aria-invalid", message ? "true" : "false");
        }
      };

      const isPrivacyConsented = () => !privacyConsent || privacyConsent.checked;

      const setSubmittingState = (submitting) => {
        isSubmitting = submitting;
        if (nextBtn) {
          nextBtn.disabled = submitting;
          if (submitting) {
            nextBtn.textContent = "Sending...";
          } else {
            refreshNavigation();
          }
          nextBtn.setAttribute("aria-busy", submitting ? "true" : "false");
        }
        if (backBtn) {
          backBtn.disabled = submitting || currentStepIndex === 0 || hasSubmitted;
        }
      };

      const collectSmartQuoteData = () => {
        const getValue = (name) =>
          wizardForm.elements[name]?.value?.trim?.() || "";
        const getChecked = (name) =>
          wizardForm.querySelector(`input[name="${name}"]:checked`)?.value || "";
        const isChecked = (name) =>
          Boolean(wizardForm.querySelector(`input[name="${name}"]:checked`));
        const getAll = (name) =>
          Array.from(
            wizardForm.querySelectorAll(`input[name="${name}"]:checked`)
          ).map((input) => input.value);
        const areaScope = getChecked("areaScope");
        const areas =
          areaScope === "some"
            ? [...getAll("commonAreas"), getValue("commonAreaOther")]
                .filter(Boolean)
                .join(", ")
            : areaScope;
        const urgency = getChecked("urgency");

        return {
          name: getValue("name"),
          email: getValue("email"),
          phone: getValue("phone"),
          contactPreference: getChecked("contactPreference"),
          marketingConsent: isChecked("marketing_consent") ? "Yes" : "No",
          offersOptIn: isChecked("promo_opt_in") ? "Yes" : "No",
          privacyConsent: privacyConsent
            ? isChecked("privacy_consent") ? "Yes" : "No"
            : "",
          // Read by id: the address search renames this field
          address: document.getElementById("clientAddress")?.value.trim() || "",
          homeType: getChecked("homeType"),
          serviceType: getChecked("serviceType"),
          frequency: getChecked("frequency"),
          deepClean: isChecked("deepClean") ? deepTip()?.answer || "" : "",
          preferredDate:
            urgency === "On a date"
              ? formatDateValue(getValue("preferredDate"))
              : "",
          urgency: urgency === "On a date" ? "" : urgency,
          bedrooms: getValue("bedrooms"),
          fullBaths: getValue("fullBaths"),
          halfBaths: getValue("halfBaths"),
          commonAreas: areas,
          conditionLevel: getChecked("conditionLevel"),
          condition:
            wizardForm
              .querySelector('input[name="conditionLevel"]:checked')
              ?.closest("label")
              .querySelector("strong").textContent || "",
          extras: getAll("extras").join(", "),
          hasPets: getChecked("hasPets"),
          petCount: getChecked("hasPets") === "yes" ? getValue("petCount") : "",
          petType: getChecked("hasPets") === "yes" ? getValue("petType") : "",
          referral_code: getValue("referral_code"),
          quote_notes: getValue("quote_notes"),
        };
      };

      const buildSummaryMessage = (data) => {
        const lines = [
          `Name: ${data.name}`,
          `Email: ${data.email}`,
          `Phone: ${data.phone}`,
          `Contact preference: ${data.contactPreference}`,
          `Photo marketing consent: ${data.marketingConsent}`,
          `Offers by email/SMS: ${data.offersOptIn}`,
          `Privacy consent: ${data.privacyConsent}`,
          `Address: ${data.address}`,
          `Space type: ${data.homeType}`,
          `Service type: ${data.serviceType}`,
          `How often: ${data.frequency}`,
          `Deep clean: ${data.deepClean}`,
          `Preferred date: ${data.preferredDate}`,
          `Urgency: ${data.urgency}`,
          `Bedrooms: ${data.bedrooms}`,
          `Full bathrooms: ${data.fullBaths}`,
          `Half bathrooms: ${data.halfBaths}`,
          `Common areas: ${data.commonAreas}`,
          `Condition level: ${data.conditionLevel}`,
          `Condition: ${data.condition}`,
          `Extras: ${data.extras}`,
          `Pets on site: ${data.hasPets}`,
          `How many pets: ${data.petCount}`,
          `Type of pets: ${data.petType}`,
          `Referral code: ${data.referral_code}`,
          `Notes: ${data.quote_notes}`,
          
        ];

        return lines.filter((line) => !line.endsWith(": ")).join("\n");
      };

      const updateSummary = () => {
        if (!summaryTarget) return;
        const data = collectSmartQuoteData();
        const count = (value, one, many) =>
          Number(value) ? `${Number(value)} ${Number(value) === 1 ? one : many}` : "";
        const join = (parts) => parts.filter(Boolean).join(" · ");
        const pets =
          data.hasPets === "yes"
            ? `${count(data.petCount, "pet", "pets") || "Pets"}${
                data.petType ? ` (${data.petType})` : ""
              }`
            : "No pets";
        const rows = [
          [
            "Clean",
            join([
              data.serviceType,
              data.frequency,
              data.deepClean ? `Deep clean: ${data.deepClean.toLowerCase()}` : "",
            ]),
          ],
          [
            "Place",
            join([
              checkedLabel("homeType"),
              count(data.bedrooms, bedroomWord(), `${bedroomWord()}s`),
              count(data.fullBaths, "bathroom", "bathrooms"),
              count(data.halfBaths, "half bathroom", "half bathrooms"),
              data.commonAreas === "Whole home" ? "" : data.commonAreas,
            ]),
          ],
          ["Condition", join([data.condition, pets])],
          [
            "Timing and extras",
            join([
              data.preferredDate || checkedLabel("urgency"),
              data.extras,
              data.quote_notes ? `“${data.quote_notes}”` : "",
            ]) || "Nothing added",
          ],
        ];
        summaryTarget.replaceChildren(
          ...rows.map(([label, value], index) => {
            const row = document.createElement("div");
            const term = document.createElement("dt");
            const detail = document.createElement("dd");
            const action = document.createElement("dd");
            const edit = document.createElement("button");
            term.textContent = label;
            detail.textContent = value;
            edit.type = "button";
            edit.textContent = "Edit";
            edit.setAttribute("aria-label", `Edit ${label.toLowerCase()}`);
            edit.addEventListener("click", () => {
              isEditing = true;
              goToStep(index);
            });
            action.className = "sq-edit";
            action.append(edit);
            row.append(term, detail, action);
            return row;
          })
        );
      };

      const checkedInput = (name) =>
        wizardForm.querySelector(`input[name="${name}"]:checked`);
      const checkedLabel = (name) =>
        checkedInput(name)?.closest("label").textContent.trim() || "";
      const isWorkplace = () =>
        ["Office", "Small business"].includes(checkedInput("homeType")?.value);
      const bedroomWord = () => (isWorkplace() ? "room" : "bedroom");

      // Suggest a deep clean for a first visit, and for every monthly visit
      const deepTip = () => {
        const service = checkedInput("serviceType")?.value;
        const often = checkedInput("frequency")?.value;
        const keepsUp = ["Weekly", "Every two weeks"].includes(often);
        if (service === "Deep clean" && keepsUp) {
          return {
            text: "Good plan. The first visit is the deep clean, then regular visits keep it up.",
          };
        }
        if (service !== "Regular cleaning" || !often) return null;
        if (often === "Monthly") {
          return {
            text: "More builds up over a month, so we recommend a deep clean each time. It takes longer than a regular clean and costs more.",
            choice: "Make each visit a deep clean",
            answer: "Every visit",
          };
        }
        if (often === "One time") {
          return {
            text: "First clean with us? We recommend a deep clean, which gets into built-up grease, soap scum and dust. It takes longer than a regular clean and costs more.",
            choice: "Make it a deep clean",
            answer: "This visit",
          };
        }
        return {
          text: "First clean with us? We recommend starting with a deep clean, so regular visits can keep it up. The first visit takes longer and costs more.",
          choice: "Start with a deep clean",
          answer: "First visit",
        };
      };
      const syncDeepTip = () => {
        const tip = deepTip();
        const choice = document.getElementById("deepTipChoice");
        const label = choice.querySelector("span");
        // A different offer needs a fresh yes
        if (label.textContent !== (tip?.choice || "")) {
          choice.querySelector("input").checked = false;
        }
        label.textContent = tip?.choice || "";
        choice.hidden = !tip?.choice;
        document.getElementById("deepTipText").textContent = tip?.text || "";
        showField("deepTip", Boolean(tip));
      };

      // Show only the questions that fit the answers so far
      const showField = (id, visible) => {
        const field = document.getElementById(id);
        if (field) field.hidden = !visible;
      };
      const syncQuestions = () => {
        // An empty home is cleaned once, so there's no "how often"
        const isMove =
          checkedInput("serviceType")?.value === "Move-in / move-out";
        const once = wizardForm.querySelector(
          'input[name="frequency"][value="One time"]'
        );
        if (isMove) once.checked = true;
        showField("frequencyField", !isMove);
        syncDeepTip();

        const work = isWorkplace();
        const home = checkedInput("homeType")?.value;
        const hasBasement = ["Townhouse", "Detached", "Bungalow"].includes(home);
        document.getElementById("bedroomLabel").textContent = work
          ? "Rooms"
          : "Bedrooms";
        showField("basementChoice", hasBasement);
        if (!hasBasement && checkedInput("areaScope")?.value.includes("basement")) {
          wizardForm.querySelector('input[name="areaScope"]').checked = true;
        }
        showField("areasField", checkedInput("areaScope")?.value === "some");
        wizardForm.querySelectorAll("[data-place]").forEach((chip) => {
          chip.hidden = (chip.dataset.place === "work") !== work;
          if (chip.hidden) chip.querySelector("input").checked = false;
        });

        showField("petDetails", checkedInput("hasPets")?.value === "yes");

        const onDate = checkedInput("urgency")?.value === "On a date";
        showField("dateField", onDate);
        wizardForm.elements.preferredDate.required = onDate;

        const reply = checkedInput("contactPreference")?.value;
        showField("phoneOptional", reply === "Email");
        showField("emailOptional", reply === "Text" || reply === "Phone");
      };
      wizardForm.addEventListener("change", (event) => {
        syncQuestions();
        // Clear the message once the question is answered
        const field = event.target.closest(".field");
        if (field?.classList.contains("has-error") && event.target.checked) {
          field.classList.remove("has-error");
          field.querySelector(".field-error").textContent = "";
        }
      });

      // Plus and minus buttons for the room counts
      const syncCounters = () => {
        wizardForm.querySelectorAll("[data-count-for]").forEach((button) => {
          const input = document.getElementById(button.dataset.countFor);
          const next = Number(input.value) + Number(button.dataset.by);
          button.disabled = next < Number(input.min) || next > Number(input.max);
        });
      };
      wizardForm.addEventListener("click", (event) => {
        const button = event.target.closest("[data-count-for]");
        if (!button) return;
        const input = document.getElementById(button.dataset.countFor);
        const next = Number(input.value) + Number(button.dataset.by);
        input.value = Math.min(Math.max(next, input.min), input.max);
        syncCounters();
      });
      wizardForm.addEventListener("input", syncCounters);

      const now = new Date();
      wizardForm.elements.preferredDate.min = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("-");
      syncQuestions();
      syncCounters();

      // Address suggestions and a small map. The field still works as plain
      // text if this can't load.
      const addressInput = document.getElementById("clientAddress");
      const addressMap = document.getElementById("addressMap");
      if (addressInput && addressMap) {
        const hideAddressMap = () => {
          addressMap.hidden = true;
          addressMap.replaceChildren();
        };
        const setUpAddress = async () => {
          try {
            await loadScript(
              "https://api.mapbox.com/search-js/v1.6.0/web.js"
            );
            const collection = window.mapboxsearch.autofill({
              accessToken: MAPBOX_TOKEN,
              options: {
                country: "ca",
                language: "en",
                proximity: [-79.87, 43.24],
              },
            });
            collection.addEventListener("retrieve", (event) => {
              const feature = event.detail?.features?.[0];
              if (!feature) return;
              const address = feature.properties?.full_address;
              // The library fills in the street first, so set the full address after it
              if (address) {
                setTimeout(() => {
                  addressInput.value = address;
                }, 0);
              }
              const map = new window.mapboxsearch.MapboxAddressMinimap();
              map.accessToken = MAPBOX_TOKEN;
              map.satelliteToggle = true;
              // The map has to be on the page before it gets the address
              addressMap.hidden = false;
              addressMap.replaceChildren(map);
              map.feature = feature;
            });
          } catch (err) {
            console.warn("Address suggestions are not available:", err);
          }
        };
        addressInput.addEventListener("focus", setUpAddress, { once: true });
        addressInput.addEventListener("input", (event) => {
          if (event.isTrusted) hideAddressMap();
        });
      }

      if (termsAgree) {
        termsAgree.addEventListener("change", () => {
          setTermsError("");
          refreshNavigation();
        });
      }

      if (privacyConsent) {
        privacyConsent.addEventListener("change", () => {
          setPrivacyError("");
          refreshNavigation();
        });
      }

      const updateProgress = (index) => {
        if (!progressFill) return;
        const ratio = (index + 1) / steps.length;
        progressFill.style.width = `${(ratio * 100).toFixed(2)}%`;
      };

      const refreshNavigation = () => {
        if (backBtn) {
          backBtn.hidden = currentStepIndex === 0;
          backBtn.disabled = currentStepIndex === 0 || hasSubmitted;
        }
        if (nextBtn) {
          if (currentStepIndex === steps.length - 1) {
            nextBtn.textContent = "Send my request";
            nextBtn.disabled = hasSubmitted || isSubmitting;
          } else {
            nextBtn.textContent = isEditing ? "Done" : defaultNextLabel;
            nextBtn.disabled = hasSubmitted || isSubmitting;
          }
        }
      };

      const goToStep = (targetIndex) => {
        const nextIndex = Math.min(
          Math.max(targetIndex, 0),
          steps.length - 1
        );
        if (nextIndex === currentStepIndex) return;
        const isFirstRender = currentStepIndex === -1;
        currentStepIndex = nextIndex;
        if (nextIndex === steps.length - 1) isEditing = false;
        setTermsError("");
        steps.forEach((step, idx) =>
          step.classList.toggle("active", idx === currentStepIndex)
        );
        if (stepLabel) {
          stepLabel.textContent = `Step ${currentStepIndex + 1} of ${steps.length}`;
        }
        if (stepTitle) {
          stepTitle.textContent =
            steps[currentStepIndex].dataset.title ||
            steps[currentStepIndex].querySelector("h3")?.textContent ||
            "";
        }
        const card = wizardForm.closest(".smartquote-card");
        if (!isFirstRender && card && card.getBoundingClientRect().top < 0) {
          card.scrollIntoView({ block: "start" });
        }
        // Start each step at its question, for screen readers too
        if (!isFirstRender) stepTitle?.focus({ preventScroll: true });
        updateProgress(currentStepIndex);
        refreshNavigation();
        if (currentStepIndex === steps.length - 1) {
          updateSummary();
          document.getElementById("answersBlock").open =
            window.matchMedia("(min-width: 769px)").matches;
        }
      };

      const validateCurrentStep = () => {
        const activeStep = steps[currentStepIndex];
        if (!activeStep) return true;
        
        // Check all required fields in the active step
        const requiredFields = activeStep.querySelectorAll("[required]");
        for (const field of requiredFields) {
          // Skip terms and privacy checkboxes as they're handled below
          if (field.id === "termsAgree" || field.id === "privacyConsent") continue;
          
          // Get the field container
          const fieldContainer = field.closest(".field");
          if (!fieldContainer) continue;
          
          const errorEl = fieldContainer.querySelector(".field-error");
          let isValid = true;
          let errorMsg = "";
          
          if (field.type === "radio") {
            // Choice validation
            if (!activeStep.querySelector(`input[name="${field.name}"]:checked`)) {
              isValid = false;
              errorMsg = "Please choose one.";
            }
          } else if (field.type === "checkbox") {
            // Checkbox validation
            if (!field.checked) {
              isValid = false;
              errorMsg = "This field is required.";
            }
          } else if (field.type === "email") {
            // Email validation
            if (!field.value.trim()) {
              isValid = false;
              errorMsg = "Email is required.";
            } else if (!field.validity.valid) {
              isValid = false;
              errorMsg = "Please enter a valid email address.";
            }
          } else if (field.type === "tel") {
            // Phone validation
            if (!field.value.trim()) {
              isValid = false;
              errorMsg = "Phone number is required.";
            }
          } else if (field.tagName === "SELECT") {
            // Select validation
            if (!field.value) {
              isValid = false;
              errorMsg = "Please select an option.";
            }
          } else if (field.tagName === "TEXTAREA") {
            // Textarea validation
            if (!field.value.trim()) {
              isValid = false;
              errorMsg = "This field is required.";
            }
          } else {
            // Text input validation
            if (!field.value.trim()) {
              isValid = false;
              errorMsg = "This field is required.";
            }
          }
          
          if (!isValid) {
            fieldContainer.classList.add("has-error");
            if (errorEl) {
              errorEl.textContent = errorMsg;
            }
            field.focus();
            // Bring the question and its message into view, not just the choice
            if (field.type === "radio") {
              fieldContainer.scrollIntoView({ block: "start" });
            }
            return false;
          } else {
            fieldContainer.classList.remove("has-error");
            if (errorEl) {
              errorEl.textContent = "";
            }
          }
        }
        
        const areasField = document.getElementById("areasField");
        if (activeStep.contains(areasField) && !areasField.hidden) {
          const hasArea = Boolean(
            areasField.querySelector("input:checked") ||
              wizardForm.elements.commonAreaOther.value.trim()
          );
          areasField.classList.toggle("has-error", !hasArea);
          areasField.querySelector(".field-error").textContent = hasArea
            ? ""
            : "Please choose at least one area.";
          if (!hasArea) {
            areasField.querySelector("label:not([hidden]) input").focus();
            return false;
          }
        }

        // Check contact preference if in this step
        const contactPrefField = activeStep.querySelector(
          "[data-contact-preference]"
        );
        if (contactPrefField) {
          const contactChecks = Array.from(
            contactPrefField.querySelectorAll(
              'input[name="contactPreference"]'
            )
          );
          const hasPreference = contactChecks.some((input) => input.checked);
          const errorEl = contactPrefField.querySelector(".field-error");
          if (!hasPreference) {
            contactPrefField.classList.add("has-error");
            if (errorEl) {
              errorEl.textContent = "Please choose how you’d like us to reply.";
            }
            contactChecks[0]?.focus();
            contactPrefField.scrollIntoView({ block: "start" });
            return false;
          }
          contactPrefField.classList.remove("has-error");
          if (errorEl) errorEl.textContent = "";
        }

        // A phone number or an email is enough, as long as we can reply their way
        const phoneInput = wizardForm.elements.phone;
        const emailInput = wizardForm.elements.email;
        if (activeStep.contains(phoneInput)) {
          const prefers = (value) =>
            contactPreferenceInputs.some(
              (input) => input.value === value && input.checked
            );
          const hasPhone = Boolean(phoneInput.value.trim());
          const hasEmail = Boolean(emailInput.value.trim());
          let phoneError = "";
          let emailError = "";
          if (!hasPhone && !hasEmail) {
            phoneError = "Please leave a phone number or an email.";
          } else if (!hasPhone && (prefers("Text") || prefers("Phone"))) {
            phoneError = "Please add your phone number so we can reach you.";
          } else if (hasPhone && phoneInput.value.replace(/\D/g, "").length < 10) {
            phoneError = "Please enter your full phone number with the area code.";
          } else if (!hasEmail && prefers("Email")) {
            emailError = "Please add your email so we can reply there.";
          } else if (hasEmail && !emailInput.validity.valid) {
            emailError = "Please enter a valid email address.";
          }
          [
            [phoneInput, phoneError],
            [emailInput, emailError],
          ].forEach(([input, message]) => {
            const field = input.closest(".field");
            field.classList.toggle("has-error", Boolean(message));
            field.querySelector(".field-error").textContent = message;
          });
          if (phoneError || emailError) {
            (phoneError ? phoneInput : emailInput).focus();
            return false;
          }
        }

        // Check Terms
        if (activeStep.contains(termsAgree) && !isTermsAccepted()) {
          setTermsError("Please agree to the Terms & Conditions to continue.");
          termsAgree?.focus();
          return false;
        }
        setTermsError("");
        
        // Check Privacy Consent
        if (activeStep.contains(privacyConsent) && !isPrivacyConsented()) {
          setPrivacyError("Please consent to the Privacy Policy to continue.");
          privacyConsent?.focus();
          return false;
        }
        setPrivacyError("");

        // Anything else the browser would reject, such as a number out of range
        const invalidField = activeStep.querySelector(
          "input:invalid, select:invalid, textarea:invalid"
        );
        if (invalidField) {
          invalidField.reportValidity();
          return false;
        }

        return true;
      };

      const handleBack = () => {
        if (currentStepIndex === 0 || hasSubmitted) return;
        goToStep(currentStepIndex - 1);
      };

      const handleFormSubmit = () => {
        const submit = async () => {
          if (hasSubmitted || isSubmitting) return;
          if (!isTermsAccepted()) {
            setTermsError("Please agree to the Terms & Conditions to continue.");
            return;
          }
          if (!isPrivacyConsented()) {
            setPrivacyError("Please consent to the Privacy Policy to continue.");
            return;
          }
          if (!wizardForm.checkValidity()) {
            const invalidStep = steps.findIndex((step) =>
              step.querySelector(
                "input:invalid, select:invalid, textarea:invalid"
              )
            );
            if (invalidStep >= 0) goToStep(invalidStep);
            validateCurrentStep();
            return;
          }
          const emailInput = wizardForm.elements.email;
          if (emailInput && !emailInput.checkValidity()) {
            emailInput.reportValidity();
            emailInput.focus();
            return;
          }
          if (wizardForm.elements._gotcha?.value) {
            return;
          }

          setError("");
          setSubmittingState(true);

          const submitPayload = async (formData) => {
            const response = await fetch(FORM_ENDPOINT, {
              method: "POST",
              headers: {
                Accept: "application/json",
              },
              body: formData,
            });
            if (response.ok) {
              return { ok: true, status: response.status };
            }
            let message = "";
            try {
              const data = await response.json();
              if (Array.isArray(data?.errors)) {
                message = data.errors.map((item) => item.message).join(" ");
              }
            } catch {
              try {
                message = await response.text();
              } catch {
                /* ignore */
              }
            }
            return { ok: false, message, status: response.status };
          };

          try {
            const data = collectSmartQuoteData();
            const summaryMessage = buildSummaryMessage(data);
            const formData = new FormData();
            Object.entries(data).forEach(([key, value]) => {
              if (key === "email" && !value) return;
              formData.append(key, value);
            });
            if (data.email) formData.append("_replyto", data.email);
            formData.append("summary_message", summaryMessage);
            formData.append("message", summaryMessage);

            const result = await submitPayload(formData);
            if (!result.ok) {
              const fallbackMessage = result.message?.trim();
              if (result.status === 403) {
                throw new Error(
                  "Formspree blocked the request (403). Verify this form allows your domain or that you are testing from the live site."
                );
              }
              if (!fallbackMessage) {
                throw new Error("submit_failed");
              }
              throw new Error(fallbackMessage);
            }

            hasSubmitted = true;
            wizardForm.reset();
            goToStep(0);
            wizardForm.hidden = true;
            wizardForm.setAttribute("aria-hidden", "true");
            if (thankYouCard) {
              thankYouCard.removeAttribute("hidden");
              thankYouCard
                .closest(".smartquote-card")
                ?.querySelector(".wizard-progress")
                ?.setAttribute("hidden", "");
              (
                thankYouCard.closest(".smartquote-card") || thankYouCard
              ).scrollIntoView({ block: "start" });
              document
                .getElementById("smartquoteThanksTitle")
                ?.focus({ preventScroll: true });
            }
          } catch (err) {
            console.warn("SmartQuote was not sent:", err);
            setError(
              "Your request was not sent. Your answers are still here, so please try again, or text 289-698-9281."
            );
          } finally {
            setSubmittingState(false);
          }
        };

        submit();
      };

      const handleNext = async () => {
        if (hasSubmitted) return;
        if (!validateCurrentStep()) return;
        if (currentStepIndex === steps.length - 1) {
          if (!isTermsAccepted()) {
            setTermsError("Please agree to the Terms & Conditions to continue.");
            return;
          }
          if (!isPrivacyConsented()) {
            setPrivacyError("Please consent to the Privacy Policy to continue.");
            return;
          }
          await handleFormSubmit();
          return;
        }
        // After an edit, go straight back to the last step
        goToStep(isEditing ? steps.length - 1 : currentStepIndex + 1);
      };

      goToStep(0);
      wizardForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (currentStepIndex === steps.length - 1) {
          handleFormSubmit();
        } else {
          handleNext();
        }
      });
      if (backBtn) {
        backBtn.addEventListener("click", (event) => {
          event.preventDefault();
          handleBack();
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener("click", (event) => {
          event.preventDefault();
          handleNext();
        });
      }
    }
  }

  // ===============================
  // 20. Cookie Consent Banner
  // ===============================

  function initCookieConsent() {
    const cookieBanner = document.getElementById("cookieConsent");
    const acceptButton = document.getElementById("acceptCookies");

    if (!cookieBanner) return;

    // Check if user has already accepted cookies
    const cookieAccepted = localStorage.getItem("dustless-cookies-accepted");

    if (cookieAccepted === "true") {
      cookieBanner.classList.add("hidden");
      return;
    }

    // Show cookie banner
    cookieBanner.classList.remove("hidden");
    cookieBanner.style.display = "block";

    // Handle accept button
    if (acceptButton) {
      acceptButton.addEventListener("click", () => {
        localStorage.setItem("dustless-cookies-accepted", "true");
        cookieBanner.classList.add("hidden");
      });
    }

    // Close banner when clicking Learn More (user will see privacy policy)
    const learnMoreLinks = cookieBanner.querySelectorAll("a");
    learnMoreLinks.forEach((link) => {
      link.addEventListener("click", () => {
        localStorage.setItem("dustless-cookies-accepted", "true");
        cookieBanner.classList.add("hidden");
      });
    });
  }

  // Initialize cookie consent when DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCookieConsent);
  } else {
    initCookieConsent();
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (navMobile?.classList.contains("open")) {
      setNavState(false);
    }
    if (chatbot?.classList.contains("open")) {
      handleChatToggle(false);
    }
    if (serviceModal?.classList.contains("is-visible")) {
      closeServiceModal();
    }
  });
})();
