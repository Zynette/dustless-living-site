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
        "A standard clean for homes in good shape: weekly, every two weeks, monthly or one time.",
      subcopy: "Regular visits from $130. One-time from $165.",
      bullets: [
        "Dusting the surfaces we can safely reach",
        "Kitchen counters, sink, stovetop and the outside of appliances",
        "Toilet, sink, tub or shower, and mirrors",
        "Floors vacuumed and mopped",
      ],
      note: "We bring our products and cloths. Please have a working vacuum and a clean mop ready, or ask us to bring ours.",
      bestFor: "homes that need upkeep",
    },
    commercial: {
      title: "Commercial & Studio Care",
      intro:
        "After-hours or early-morning cleaning for small offices, studios and shops.",
      subcopy:
        "We price these after a closer look. Tell us the type of space, the size and how often you need it.",
      bullets: [
        "Reception, display and waiting areas",
        "Washrooms",
        "Floors, mirrors and the spots people touch most",
      ],
      bestFor: "small teams & studios",
    },
    deep: {
      title: "Deep Cleaning Reset",
      intro:
        "Everything in a standard clean, plus the buildup and detail regular visits don’t cover.",
      subcopy: "From $235. We recommend it for your first visit.",
      bullets: [
        "Baseboards and trim we can reach",
        "Doors, light switches and cabinet fronts",
        "Extra time on grease, soap scum and other buildup in the kitchen and bathrooms",
        "Inside the oven, fridge or cabinets, if you add it",
      ],
      note: "Some stains and mineral marks are permanent. We’ll tell you when we think that’s the case.",
      bestFor: "a first visit or a seasonal clean",
    },
    move: {
      title: "Move-In / Move-Out",
      intro: "A deep clean of an empty home before the keys change hands.",
      subcopy: "From $325.",
      bullets: [
        "Everything in a deep clean",
        "Edges, corners and reachable sills in the empty rooms",
        "Inside the oven, fridge, cabinets and drawers, if you add them",
      ],
      note: "Please have the home empty and the power and water on.",
      bestFor: "renters, landlords and sellers",
    },
    airbnb: {
      title: "Airbnb / Short-Term Rental",
      intro: "Turnovers between guest stays, depending on timing.",
      subcopy: "We price these after a closer look.",
      bullets: [
        "Kitchen and bathroom cleaned between guests",
        "Beds made with the linens you leave out",
        "Floors vacuumed and mopped",
      ],
      note: "Share check-in windows and host notes so we can plan around them.",
      bestFor: "short-term rentals",
    },
    addons: {
      title: "Add-Ons & Specialty Care",
      intro:
        "Add these to any clean. Each has a set price, shown in your estimate.",
      subcopy: "Please empty appliances, cabinets and drawers first.",
      bullets: [
        "Inside the oven, fridge or microwave",
        "Inside cabinets and drawers",
        "Inside of windows we can reach",
        "Extra pet hair in one area",
        "Changing the bedsheets",
      ],
      note: "Don’t see what you need? Ask us in your notes.",
      bestFor: "one or two areas that need more",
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
      <a class="btn btn-primary" href="quote.html?service=${key}">Get My Instant Estimate</a>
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
  // 8. Address suggestions on the quote page
  // ===============================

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
