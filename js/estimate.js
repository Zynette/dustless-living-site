// Instant estimate on the quote page.
// Prices come from /api/estimate. Answers stay in this page's memory only.
// "plan" is what they'd like after the first visit. It never signs them up.
(() => {
  const form = document.getElementById("estimateForm");
  if (!form) return;

  const $ = (id) => document.getElementById(id);
  const FORM_ENDPOINT = "https://formspree.io/f/xlgdjnzn";
  const PHONE = "+12896989281";
  const EMAIL = "dustlessliving@gmail.com";

  const steps = Array.from(form.querySelectorAll(".wizard-step"));
  const layout = $("estimate");
  const summary = $("summary");
  const result = $("estimateResult");
  const controls = $("estimateControls");
  const RESULT = steps.length;
  let view = 0;
  let editing = false;
  let answer = null; // last reply from the price service
  let answeredFor = null; // the answers that reply belongs to
  let updating = false;
  let pricesDown = false;
  let plan = null; // "first", "weekly", "biweekly", "monthly", or null until they choose
  let firstVisit = null; // only when they pick one themselves
  let everyVisit = new Set(); // extras they want on every regular visit
  let steamOffered = false;
  const photos = window.quotePhotos($("detailPhotos"));

  // The same reference and key on every try, so a repeat is easy to spot
  const reference = Array.from(
    crypto.getRandomValues(new Uint8Array(5)),
    (byte) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[byte % 32]
  ).join("");
  const requestKey = Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");

  const dollars = (amount) =>
    new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: "CAD",
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  const span = (low, high) =>
    low === high ? dollars(low) : `${dollars(low)} to ${dollars(high)}`;
  const make = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  // ---------- Answers ----------
  const chosen = (name) => form.querySelector(`input[name="${name}"]:checked`);
  const value = (name) => chosen(name)?.value || null;
  const label = (name) => {
    const input = chosen(name);
    if (!input) return "";
    const choice = input.closest("label");
    const box = (choice.querySelector("strong") || choice.querySelector("span")).cloneNode(true);
    box.querySelectorAll("em").forEach((price) => price.remove());
    return box.textContent.trim();
  };
  const number = (name) => {
    const picked = value(name);
    return picked === null || picked === "more" ? picked : Number(picked);
  };
  const extraRows = Array.from(form.querySelectorAll("[data-extra]"));
  const extraAmount = (row) =>
    row.querySelector("input[type=checkbox]").checked
      ? Number(row.querySelector("output")?.value || 1)
      : 0;
  const ticked = (name) =>
    Array.from(form.querySelectorAll(`input[name="${name}"]:checked`), (input) => input.value);
  const checkedAlso = () => ticked("also");
  // A question that's hidden doesn't count, even if it was answered before
  const ifShown = (field, answer) => ($(field).hidden ? null : answer);
  const LOOKS = ["kitchen", "bathroom", "floors"];

  const readAnswers = () => ({
    area: form.elements.area.value.trim(),
    home: value("home"),
    size: value("size"),
    beds: number("beds"),
    baths: number("baths"),
    halfBaths: number("halfBaths"),
    basement: ifShown("basementField", value("basement")),
    partial: Boolean(chosen("partial")),
    secondKitchen: checkedAlso().includes("Second kitchen"),
    service: value("service"),
    firstVisit,
    looks: Object.fromEntries(LOOKS.map((area) => [area, $(`${area}Look`).hidden ? "skip" : value(area)])),
    spots: Boolean(ifShown("marksField", chosen("spots"))),
    blocked: ifShown("reachField", value("reach")) === "blocked",
    petHair: ifShown("petHairField", value("petHair")) === "lots",
    contents: ["some", "furnished"].includes(ifShown("contentsField", value("contents"))),
    unsafe: Boolean(chosen("unsafe")),
    equipment: value("equipment"),
    parking: Boolean(chosen("parking")),
    everyVisit: [...everyVisit],
    extras: Object.fromEntries(
      extraRows.map((row) => [row.dataset.extra, extraAmount(row)]).filter(([, amount]) => amount)
    ),
    steamAreas: steamOffered && !$("steamExtra").hidden ? Number(value("steamAreas")) : 0,
    somethingElse: Boolean(chosen("somethingElse")),
  });

  const choose = (name, picked) => {
    const input = form.querySelector(`input[name="${name}"][value="${picked}"]`);
    if (input) input.checked = true;
  };

  // ---------- Prices ----------
  const cache = new Map();
  let latest = 0;
  let waiting;
  const askForPrice = async () => {
    const ticket = ++latest;
    const key = JSON.stringify(readAnswers());
    let reply = null;
    try {
      if (!cache.has(key)) {
        const response = await fetch("/api/estimate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: key,
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw new Error(`Status ${response.status}`);
        cache.set(key, await response.json());
      }
      reply = cache.get(key);
    } catch (err) {
      if (ticket === latest) console.warn("The estimate could not load:", err);
    }
    if (ticket !== latest) return;
    answer = reply;
    answeredFor = reply && key;
    pricesDown = !reply;
    setUpdating(false);
    render();
  };
  // While a new price is on its way, the old one can't be seen or sent
  const setUpdating = (on) => {
    updating = on;
    summary.setAttribute("aria-busy", String(on));
    layout.classList.toggle("is-updating", on);
    [$("requestBlock"), $("budgetBlock")].forEach((block) => { block.inert = on; });
  };
  const refresh = () => {
    clearTimeout(waiting);
    latest += 1; // a reply to older answers no longer counts
    const same = answeredFor === JSON.stringify(readAnswers());
    setUpdating(!same && !chosen("unsafe"));
    if (updating) waiting = setTimeout(askForPrice, 120);
    render();
  };

  // ---------- Questions that depend on other answers ----------
  const syncQuestions = () => {
    const home = value("home");
    const service = value("service");
    $("basementField").hidden = !["house", "townhouse"].includes(home);
    $("frequencyField").hidden = service !== "recurring";

    const basement = $("basementField").hidden ? null : value("basement");
    $("sizeHint").textContent = [
      "A close guess is fine.",
      basement === "include" && "Count the basement too.",
      basement === "exclude" && "Leave the basement out.",
      basement === "unknown" && "Count the basement only if you want it cleaned.",
    ].filter(Boolean).join(" ");
    if (chosen("partial")) {
      $("sizeHint").textContent = "Answer for just the rooms you want cleaned. Add them in the notes on the last step.";
    }

    // Only what fits this home
    $("bathroomLook").hidden = value("baths") === "0" && value("halfBaths") === "0";
    form.querySelectorAll("[data-skip]").forEach((chip) => {
      chip.hidden = !chosen("partial");
      if (chip.hidden) chip.querySelector("input").checked = false;
    });
    form.querySelectorAll("[data-homes]").forEach((chip) => {
      chip.hidden = Boolean(home) && !chip.dataset.homes.split(" ").includes(home);
      if (chip.hidden) chip.querySelector("input").checked = false;
    });
    const needsWork = (area) => ["buildup", "heavy"].includes(value(area));
    $("greaseField").hidden = !needsWork("kitchen");
    $("secondLookField").hidden = !checkedAlso().includes("Second kitchen");
    $("marksField").hidden = $("bathroomLook").hidden || !needsWork("bathroom");
    $("petHairField").hidden = !chosen("pets");
    $("reachField").hidden = !chosen("belongings");
    $("contentsField").hidden = service !== "move";
    $("otherTaskField").hidden = !chosen("somethingElse");
    $("petHairNote").textContent = ["some", "lots"].includes(value("petHair")) && chosen("pets")
      ? "You mentioned pet hair. This covers one area we agree on."
      : "One area we agree on";

    // Offer a different first visit only where both would do
    const reason = answer?.first?.reason;
    const light = reason === "light" && service !== "once";
    const extra = reason === "extra";
    const mustBeDeep = reason === "buildup";
    $("firstVisitTip").hidden = !(light || extra || mustBeDeep);
    $("firstVisitField").hidden = mustBeDeep;
    $("firstVisitText").textContent = light
      ? "A standard clean is enough to start. A deep clean also gets the baseboards, doors, switches and cabinet fronts."
      : extra
        ? "It’s due for a bit more attention, so we’d start with a deep clean. It adds the baseboards, doors, switches and cabinet fronts."
        : "With buildup, the first visit needs to be a deep clean. A standard clean wouldn’t get through it.";
    const start = firstVisit || answer?.first?.types[0];
    form.querySelectorAll('input[name="firstVisit"]').forEach((input) => { input.checked = input.value === start; });

    const deep = answer?.first?.types || [];
    const includesDeep = ["deep", "move"].includes(deep[deep.length - 1]);
    const baseboards = form.querySelector('[data-extra="baseboards"]');
    const covered = includesDeep && deep.length === 1;
    baseboards.classList.toggle("is-included", covered);
    baseboards.querySelector("input").disabled = covered;
    if (covered) baseboards.querySelector("input").checked = false;
    $("baseboardsNote").textContent = covered
      ? "Already included in your clean"
      : "For a standard clean, up to 1,000 sq ft";
    $("steamExtra").hidden = !(steamOffered && deep.length === 1 && deep[0] === "deep");
  };

  form.addEventListener("change", ({ target }) => {
    if (target.name === "firstVisit") firstVisit = target.value;
    if (target.name === "frequency") plan = target.value;
    if (target.name === "service") {
      firstVisit = null;
      plan = { recurring: value("frequency"), once: "first", deep: "first", move: "first" }[target.value] || null;
    }
  });

  // ---------- Extras ----------
  extraRows.forEach((row) => {
    const box = row.querySelector("input");
    const name = row.querySelector("strong").textContent;
    box.addEventListener("change", () => {
      const counter = row.querySelector(".sq-stepper");
      if (counter) counter.hidden = !box.checked;
    });
    if (!["cabinets", "windows", "linens"].includes(row.dataset.extra)) return;
    const output = make("output", { value: row.dataset.start || "1" });
    const stepper = make("div", { className: "sq-stepper", hidden: true });
    [-1, 1].forEach((by) => {
      const button = make("button", { type: "button", textContent: by < 0 ? "−" : "+" });
      button.setAttribute("aria-label", `${by < 0 ? "Fewer" : "More"}: ${name}`);
      button.addEventListener("click", () => {
        const max = answer?.menu?.extras?.[row.dataset.extra]?.max || 10;
        output.value = String(Math.min(Math.max(Number(output.value) + by, 1), max));
        refresh();
      });
      stepper.append(button);
      if (by < 0) stepper.append(output);
    });
    row.append(stepper);
  });

  // Show the prices the price service is using
  const syncPriceLabels = (menu) => {
    const suffix = { windows: " each", linens: " a bed" };
    extraRows.forEach((row) => {
      const extra = menu.extras[row.dataset.extra];
      if (extra) row.querySelector("em").textContent = `$${extra.price}${suffix[row.dataset.extra] || ""}`;
    });
    form.querySelectorAll("[data-tool]").forEach((price) => {
      price.textContent = `+$${menu.equipment[price.dataset.tool]}`;
    });
    steamOffered = Boolean(menu.steam);
    form.querySelectorAll("[data-steam]").forEach((price) => {
      price.textContent = menu.steam ? `$${menu.steam[price.dataset.steam]}` : "";
    });
  };

  // ---------- Words for the estimate ----------
  const SERVICE = { once: "Standard clean", deep: "Deep clean", move: "Move-in or move-out clean" };
  const OFTEN = { weekly: "Weekly", biweekly: "Every 2 weeks", monthly: "Monthly" };
  const plural = (amount, one, many) => `${amount} ${amount === 1 ? one : many}`;
  const lineName = (line, types) => {
    const extra = form.querySelector(`[data-extra="${line.id}"] strong`)?.textContent;
    return {
      base: `${types.length > 1 ? "Standard to deep clean" : SERVICE[types[0]]}, ${label("size").toLowerCase()}`,
      beds: `${plural(line.amount, "extra bedroom", "extra bedrooms")}`,
      baths: `${plural(line.amount, "extra full bathroom", "extra full bathrooms")}`,
      halfBaths: plural(line.amount, "half bathroom", "half bathrooms"),
      windows: `Inside of ${plural(line.amount, "window pane", "window panes")}`,
      cabinets: `Inside ${plural(line.amount, "cabinet or drawer", "cabinets or drawers")}`,
      linens: `Change the sheets on ${plural(line.amount, "bed", "beds")}`,
      steam: `Steam detailing, ${plural(line.amount, "area", "areas")}`,
      equipment: {
        "need-vacuum": "We bring a vacuum",
        "need-mop": "We bring a mop",
        "need-both": "We bring a vacuum and mop",
      }[value("equipment")] || "A vacuum and mop, if you need ours",
      travel: line.high ? "Travel, estimated" : "Travel",
    }[line.id] || extra;
  };
  // Work with no price yet, then answers that could change the price: [full line, short name]
  const OPEN = {
    travel: ["The travel fee. We’ll work it out from your location.", "travel"],
    parking: ["Paid parking near you", "parking"],
    secondKitchen: ["The second kitchen", "second kitchen"],
    baseboards: ["Detailed baseboards for a home this size, if it’s a standard clean", "baseboards"],
    somethingElse: ["The something else you added", "something else"],
    condition: ["How it looks right now. A photo or a few words will settle it.", "condition"],
    petHair: ["How much pet hair there is", "pet hair"],
    contents: ["What will still be in the home. This price is for an empty one.", "what’s staying"],
    equipment: ["Whether we bring the vacuum and mop", "vacuum and mop"],
    basement: ["Whether to include the basement", "basement"],
    rooms: ["Which rooms to clean", "rooms"],
    size: ["The size. That’s a lot of bedrooms for the size you picked.", "size"],
  };
  const openItems = (visit) => [...visit.pending, ...visit.confirm];
  const shortNames = (ids) => ids.map((id) => OPEN[id][1]);
  const andList = (words) =>
    words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}` : words[0];
  const REASON = {
    light: {
      once: "You’ve kept it up, so a standard clean is a good place to start.",
      deep: "You chose a deep clean to start. It also gets the baseboards, doors, switches and cabinet fronts.",
    },
    extra: {
      deep: "It’s due for a bit more attention, so we’d start with a deep clean. It also gets the baseboards, doors, switches and cabinet fronts.",
      once: "You picked a standard clean. A deep clean would also get the baseboards, doors, switches and cabinet fronts.",
    },
    buildup: "You picked a photo with some buildup, so the first visit needs to be a deep clean. A standard clean wouldn’t get through it.",
    unsure: "You weren’t sure about part of it, so this runs from a standard clean to a deep clean. A photo or a short description will settle it.",
    asked: "You asked for a deep clean, so that’s what this covers.",
    empty: "An empty home gets a deep clean, plus the edges, corners and sills we can reach.",
  };
  const INCLUDED = {
    once: [
      "Dusting the surfaces we can safely reach",
      "Kitchen counters, sink, stovetop and the outside of appliances",
      "Toilet, sink, tub or shower, and mirrors",
      "Floors vacuumed and mopped",
      "Everyday spots and smudges wiped",
      "Our cleaning products and cloths",
    ],
    deep: [
      "Everything in a standard clean",
      "Baseboards and trim we can reach",
      "Doors, light switches and cabinet fronts",
      "Extra time on kitchen and bathroom buildup",
    ],
    move: [
      "Everything in a deep clean",
      "Edges, corners and reachable sills in the empty rooms",
      "Detailing for the handover",
    ],
  };
  const firstSentence = (types) =>
    types.length > 1 ? "Standard or deep clean" : SERVICE[types[0]];

  // ---------- Showing the estimate ----------
  const list = (items, className) =>
    make("ul", { className }, ...items.map((text) => make("li", { textContent: text })));
  const ASSESSMENT = "Your home needs a personalized assessment so we can provide a fair and accurate quote.";
  const NOT_SAFE = "We’re not able to take on homes with mould, pests, biohazards or blocked rooms. A restoration or specialist cleaning company can help you safely.";

  const describe = () => {
    // Checked here first, so it holds even when the price service is down
    if (chosen("unsafe")) return { kind: "unavailable", title: "We can’t take this one on", sub: NOT_SAFE };
    if (updating) return { kind: "updating", title: "", sub: "Updating your price…" };
    if (pricesDown) {
      return {
        kind: "down",
        title: "",
        sub: "We can’t load prices right now. Your answers are safe. Try again, or send them and we’ll price it for you.",
      };
    }
    if (!answer || answer.outcome === "incomplete") {
      const left = answer?.missing?.length;
      return {
        kind: "empty",
        title: "",
        sub: left && left < 5
          ? `${plural(left, "more answer", "more answers")} and your price shows up here.`
          : "Answer a few questions and your price shows up here.",
      };
    }
    if (answer.outcome === "assessment") {
      return answer.reasons.includes("area")
        ? { kind: "assessment", title: "That’s outside our usual area", sub: "We clean in Hamilton and Burlington. If the postal code is a typo, please fix it. If not, send your answers and we’ll tell you if we can fit it in." }
        : { kind: "assessment", title: "Let’s take a closer look", sub: ASSESSMENT };
    }
    const { first } = answer;
    return {
      kind: "estimate",
      title: span(first.totalLow, first.totalHigh),
      sub: `${firstSentence(first.types)}, first visit`,
      tax: first.tax ? "Tax included" : "Before any applicable tax",
      then: answer.regular.find((visit) => visit.frequency === plan),
    };
  };

  const render = () => {
    if (answer?.menu) syncPriceLabels(answer.menu);
    syncQuestions();
    const now = describe();
    const first = answer?.first;
    const open = now.kind === "estimate" && first.pending.length;
    form.classList.toggle("is-unsafe", now.kind === "unavailable");
    summary.dataset.kind = now.kind;
    $("sumLabel").textContent =
      now.kind !== "estimate" ? "Your estimate" : open ? "Subtotal so far" : "Estimated total";
    $("sumPrice").textContent = now.title;
    $("sumSub").textContent = now.sub;
    $("peekPrice").textContent =
      { estimate: now.title, assessment: "Needs a look", unavailable: "Not available", updating: "…", down: "Try again" }[now.kind] || "–";

    const body = [];
    if (now.kind === "down") {
      const retry = make("button", { type: "button", className: "est-link", textContent: "Try again" });
      retry.addEventListener("click", refresh);
      body.push(retry);
    }
    if (now.kind === "estimate") {
      if (now.then) {
        body.push(make("p", { className: "est-then" },
          make("span", { textContent: `Then ${OFTEN[now.then.frequency].toLowerCase()}` }),
          make("strong", { textContent: `${span(now.then.totalLow, now.then.totalHigh)} a visit` })));
      }
      const rows = first.lines.map((line) => [
        lineName(line, first.types),
        line.high ? span(line.low, line.high) : "Included",
      ]);
      if (first.tax) {
        rows.push([`HST (${Math.round(first.tax.rate * 100)}%)`, span(first.tax.low, first.tax.high)]);
      }
      const table = make("dl", { className: "est-lines" },
        ...rows.map(([name, price]) =>
          make("div", {}, make("dt", { textContent: name }), make("dd", { textContent: price }))),
        make("div", { className: "est-total" },
          make("dt", { textContent: open ? "Subtotal so far" : "Estimated total" }),
          make("dd", { textContent: now.title })));
      const details = make("details", { className: "est-more", open: view !== RESULT || !narrow.matches }, make("summary", { textContent: "What makes up the price" }), table);
      const toConfirm = openItems(first).map((id) => OPEN[id][0]);
      body.push(details);
      if (toConfirm.length) {
        body.push(make("div", { className: "est-pending" },
          make("p", { textContent: "Still to confirm" }), list(toConfirm)));
      }
      body.push(make("details", { className: "est-more" },
        make("summary", { textContent: "What’s included" }),
        list(INCLUDED[first.types[0]], "est-included"),
        ...(first.types.length > 1
          ? [make("p", { className: "est-note", textContent: "If it needs a deep clean, that also covers:" }), list(INCLUDED.deep.slice(1), "est-included")]
          : []),
        make("p", { className: "est-note", textContent: "Insides of appliances, cabinets and closets are extra." })));
      body.push(make("p", { className: "est-fine", textContent: `${now.tax}. This is a preliminary estimate. We review your home’s details and confirm the price in writing before you book.` }));
    }
    $("sumBody").replaceChildren(...body);
    if (view === RESULT) renderResult(now);
  };

  const renderResult = (now) => {
    if (now.kind === "updating") return; // the old prices are hidden until the new ones arrive
    const priced = now.kind === "estimate";
    const gone = now.kind === "unavailable";
    $("resultTitle").textContent = priced ? "Here’s your estimate" : gone ? "Thank you for telling us" : "Thanks, that helps";
    const reason = priced && REASON[answer.first.reason];
    $("resultIntro").textContent = priced
      ? reason[answer.first.type] || reason
      : gone
        ? "If you ticked that box by mistake, go back and change it."
        : now.kind === "down"
          ? "Send us your answers and we’ll work out one flat price."
          : answer?.reasons?.includes("area")
            ? "Send us your answers and we’ll tell you if we can fit it in."
            : "Add a photo or a few words when you send this, and we’ll reply with one flat price. No separate visit is usually needed.";
    const other = priced && answer.other;
    $("otherFirst").hidden = !other;
    if (other) {
      $("otherFirstText").textContent = other.type === "deep" ? "Prefer a deep clean first?" : "Prefer a standard clean first?";
      $("otherFirstBtn").textContent = `Switch to ${span(other.totalLow, other.totalHigh)}`;
    }
    $("requestBlock").hidden = gone;
    $("budgetBlock").hidden = !priced;
    renderRegular(priced);
    if (priced) renderSavings();
    renderAnswers();
    renderRequest();
  };
  $("otherFirstBtn").addEventListener("click", () => {
    firstVisit = answer.other.type;
    refresh();
    $("resultTitle").focus({ preventScroll: true });
  });

  // What each regular visit would cost, and the choice of just the first one
  const planRow = (id, title, note, price) => {
    const input = make("input", { type: "radio", name: "plan", value: id, checked: plan === id });
    input.addEventListener("change", () => {
      plan = id;
      choose("frequency", id);
      render();
      document.querySelector(`input[name="plan"][value="${id}"]`).focus({ preventScroll: true });
    });
    return make("label", { className: "sq-row est-row" }, input,
      make("span", {}, make("strong", { textContent: title }), make("small", { textContent: note }), ...price));
  };
  const renderRegular = (priced) => {
    const visits = priced ? answer.regular : [];
    $("regularBlock").hidden = !visits.length;
    if (!visits.length) return;
    $("regularOptions").replaceChildren(
      ...visits.map((visit) => {
        const open = shortNames(visit.pending);
        return planRow(
          visit.frequency,
          OFTEN[visit.frequency],
          [
            visit.frequency === "monthly" && "Once a calendar month",
            open.length && `Subtotal so far • ${andList(open)} still to confirm`,
          ].filter(Boolean).join(". "),
          [make("em", {}, span(visit.totalLow, visit.totalHigh), " ", make("small", { textContent: "per visit" }))]
        );
      }),
      planRow("first", "Only the first visit", "Decide about the rest later", [])
    );
    const added = answer.repeat.filter((extra) => extra.price !== null);
    $("repeatExtras").hidden = !added.length;
    $("repeatList").replaceChildren(
      ...added.map(({ id, price }) => {
        const input = make("input", { type: "checkbox", checked: everyVisit.has(id) });
        input.addEventListener("change", () => {
          if (input.checked) everyVisit.add(id);
          else everyVisit.delete(id);
          refresh();
        });
        return make("label", { className: "sq-check" }, input,
          make("span", { textContent: `${form.querySelector(`[data-extra="${id}"] strong`).textContent}, every visit (+${dollars(price)})` }));
      })
    );
    $("regularNote").textContent =
      `${answer.first.tax ? "Tax included" : "Before any applicable tax"}. We confirm the regular price once we’ve seen the home.`;
  };

  // ---------- Budget ----------
  const saveName = (option) => {
    const extra = option.id.startsWith("extra:") &&
      (form.querySelector(`[data-extra="${option.id.slice(6)}"] strong`)?.textContent || "Steam detailing");
    if (extra) return `Leave out: ${extra.toLowerCase()}`;
    return {
      ownTools: "Use your own vacuum and mop",
      bedroom: "Skip one bedroom",
      bathroom: "Skip one full bathroom",
      halfBath: "Skip one half bathroom",
      standard: "Start with a standard clean",
    }[option.id];
  };
  const snapshot = () => ({
    inputs: Array.from(form.elements).filter((input) => "checked" in input).map((input) => [input, input.checked]),
    counts: Array.from(form.querySelectorAll("output"), (output) => [output, output.value]),
    firstVisit,
    plan,
  });
  let undo = null;
  const renderSavings = () => {
    const limit = Number($("budget").value.replace(/\D/g, ""));
    const total = answer.first.totalHigh;
    const open = openItems(answer.first);
    const gap = `${dollars(Math.abs(limit - total))} ${total <= limit ? "under" : "over"} ${dollars(limit)}`;
    $("budgetStatus").textContent = !limit
      ? ""
      : open.length
        ? `So far the first visit is ${gap}. We still need to confirm: ${shortNames(open).join(", ")}.`
        : `The first visit is ${gap}${answer.first.tax ? "" : ", before any applicable tax"}.`;
    $("savings").replaceChildren(
      ...answer.save.map((option) => {
        const button = make("button", { type: "button", className: "btn btn-soft", textContent: "Apply" });
        button.setAttribute("aria-label", `${saveName(option)}, ${dollars(option.save)} less`);
        button.addEventListener("click", () => {
          undo = snapshot();
          for (const [name, next] of Object.entries(option.change)) {
            if (name === "partial") form.elements.partial.checked = true;
            else if (name === "firstVisit") firstVisit = next;
            else if (name === "extras") {
              extraRows.forEach((row) => {
                if (next[row.dataset.extra]) return;
                row.querySelector("input").checked = false;
                row.querySelector(".sq-stepper")?.setAttribute("hidden", "");
              });
            } else choose(name, next);
          }
          $("undoText").textContent = `Done: ${saveName(option).toLowerCase()}.`;
          $("undoRow").hidden = false;
          refresh();
          $("undoBtn").focus({ preventScroll: true });
        });
        return make("li", {},
          make("span", {}, make("strong", { textContent: saveName(option) }), make("small", { textContent: `${dollars(option.save)} less` })),
          button);
      })
    );
    if (!answer.save.length) {
      $("savings").append(make("li", { textContent: "This is already the simplest version of this clean. Tell us which areas matter most and we’ll see what we can do." }));
    }
  };
  $("undoBtn").addEventListener("click", () => {
    undo?.inputs.forEach(([input, was]) => { input.checked = was; });
    undo?.counts.forEach(([output, was]) => { output.value = was; });
    if (undo) ({ firstVisit, plan } = undo);
    extraRows.forEach((row) => {
      const stepper = row.querySelector(".sq-stepper");
      if (stepper) stepper.hidden = !row.querySelector("input").checked;
    });
    undo = null;
    $("undoRow").hidden = true;
    refresh();
  });
  ["budget", "priorities", "detailWords"].forEach((id) =>
    $(id).addEventListener("input", () => {
      if (answer?.first) renderSavings();
      if (!updating) renderRequest();
    })
  );

  // ---------- Answers and the request text ----------
  const extrasText = () =>
    extraRows.filter(extraAmount).map((row) => {
      const amount = row.querySelector("output")?.value;
      return row.querySelector("strong").textContent + (amount ? ` x${amount}` : "");
    }).concat(
      answer?.first?.lines.some((line) => line.id === "steam") ? `Steam detailing x${value("steamAreas")}` : [],
      chosen("somethingElse") ? "Something else" : []
    ).join("; ");

  // How each part looks, with what they noticed there
  const NAMES = { kitchen: "Kitchen", bathroom: "Bathroom", floors: "Floors" };
  const lookOf = (area) => {
    if ($(`${area}Look`).hidden || !chosen(area)) return "";
    const noticed = [
      ...(area === "kitchen" && !$("greaseField").hidden ? ticked("grease") : []),
      ...(area === "bathroom" && !$("marksField").hidden ? ticked("marks") : []),
      ...(area === "bathroom" && !$("marksField").hidden && chosen("spots") ? ["Dark spots"] : []),
    ];
    return label(area) + (noticed.length ? ` (${noticed.join(", ").toLowerCase()})` : "");
  };
  const lookText = (area) => lookOf(area) && `${NAMES[area]}: ${lookOf(area).toLowerCase()}`;
  const petsText = () =>
    chosen("pets") ? ["Yes", label("petHair") && `hair: ${label("petHair").toLowerCase()}`].filter(Boolean).join(", ") : "";
  const accessText = () => ["belongings", "high", "stairs", "parking"].filter(chosen).map(label);

  const serviceText = () =>
    value("service") === "recurring" && OFTEN[plan] ? `Regular cleaning, ${OFTEN[plan].toLowerCase()}` : label("service");

  const renderAnswers = () => {
    const rows = [
      ["Home", 0, [form.elements.area.value.trim(), label("home"), label("size"), value("beds") === "0" ? "Studio" : `${label("beds")} bed`, `${label("baths")} full bath`, value("halfBaths") !== "0" && `${label("halfBaths")} half bath`]],
      ["Cleaning", 1, [serviceText(), label("equipment")]],
      ["Right now", 2, [...LOOKS.map(lookText), petsText() && `Pets: ${petsText()}`, ...accessText()]],
      ["Extras and notes", 3, [extrasText() || "No extras", form.elements.otherTask.value.trim(), form.elements.notes.value.trim()]],
    ];
    $("answersList").replaceChildren(
      ...rows.map(([name, step, parts]) => {
        const edit = make("button", { type: "button", textContent: "Edit" });
        edit.setAttribute("aria-label", `Edit ${name.toLowerCase()}`);
        edit.addEventListener("click", () => {
          editing = true;
          show(step);
        });
        return make("div", {},
          make("dt", { textContent: name }),
          make("dd", { textContent: parts.filter(Boolean).join(" · ") }),
          make("dd", { className: "sq-edit" }, edit));
      })
    );
  };

  const priced = () => describe().kind === "estimate";
  const taxText = () => (answer.first.tax ? "tax included" : "before tax");
  const soFar = (visit) => (visit.pending.length ? " so far" : "");
  const firstText = () =>
    `${firstSentence(answer.first.types)} ${span(answer.first.totalLow, answer.first.totalHigh)}${soFar(answer.first)}`;
  const estimateText = () =>
    priced()
      ? `${firstText()}, ${taxText()}`
      : answer?.outcome === "assessment" && !pricesDown
        ? "Priced after a closer look"
        : "Not shown, prices could not load";
  const regularText = (visits) =>
    `${visits.map((visit) => `${OFTEN[visit.frequency]} ${span(visit.totalLow, visit.totalHigh)}`).join(", ")} per visit${soFar(visits[0])}`;
  // What's still open, and which visits it touches
  const openText = () => {
    const later = new Set(answer.regular.flatMap(openItems));
    return openItems(answer.first)
      .map((id) => `${OPEN[id][1]}${later.size && !later.has(id) ? " (first visit)" : ""}`)
      .join("; ");
  };
  const planText = () => (plan === "first" ? "Only the first visit" : OFTEN[plan] || "");

  // Plain labelled lines, easy to read in a text, an email or a message
  const requestBody = () => {
    const oneLine = (text) => text.replace(/\s*\n\s*/g, " / ").trim();
    const budget = $("budget").value.replace(/\D/g, "");
    const regular = priced() && answer.regular.length;
    const repeated = regular ? answer.repeat.filter((extra) => everyVisit.has(extra.id)) : [];
    return [
      ["Area", form.elements.area.value.trim() || "Not given"],
      ["Home", label("home")],
      ["Basement", $("basementField").hidden ? "" : label("basement")],
      ["Size", label("size")],
      ["Only some rooms", chosen("partial") ? "Yes" : ""],
      ["Bedrooms", label("beds")],
      ["Full bathrooms", label("baths")],
      ["Half bathrooms", label("halfBaths")],
      ["Also clean", checkedAlso().join("; ")],
      ["Cleaning", label("service")],
      ["First visit", priced() ? firstSentence(answer.first.types) : ""],
      ...LOOKS.map((area) => [NAMES[area], lookOf(area)]),
      ["Second kitchen", $("secondLookField").hidden ? "" : label("secondLook")],
      ["Pets", petsText()],
      ["Belongings", chosen("belongings") ? label("reach") || "Some in the way" : ""],
      ["Access", ["high", "stairs"].filter(chosen).map(label).join("; ")],
      ["Empty", $("contentsField").hidden ? "" : label("contents")],
      ["Vacuum and mop", label("equipment")],
      ["Parking", chosen("parking") ? "Paid parking" : ""],
      ["Extras", extrasText() || "None"],
      ["Every visit", repeated.map(({ id }) => form.querySelector(`[data-extra="${id}"] strong`).textContent).join("; ")],
      ["After that", value("service") === "move" ? "" : planText() || "Not decided"],
      ["Budget", budget && `$${budget}`],
      ["Priority areas", oneLine($("priorities").value)],
      ["Something else", $("otherTaskField").hidden ? "" : oneLine(form.elements.otherTask.value)],
      ["Extra detail", $("detailBlock").hidden ? "" : oneLine($("detailWords").value)],
      ["Notes", oneLine(form.elements.notes.value)],
      ["Estimate shown", estimateText()],
      ["Regular visits shown", regular ? `${regularText(answer.regular)}, ${taxText()}` : ""],
      ["Still to confirm", priced() ? openText() : ""],
    ].filter(([, text]) => text).map(([name, text]) => `${name}: ${text}`).join("\n");
  };
  let sent = null; // { body, revision } of the last request that got through
  const revision = () => (sent ? sent.revision + (sent.body === requestBody() ? 0 : 1) : 1);
  const requestText = () =>
    `Dustless Living estimate request\n${requestBody()}\nReference: ${reference}, revision ${revision()}, format 5`;
  const messageText = () => `Hi, I’d like a written quote please.\n\n${requestText()}`;

  // ---------- Sending the request ----------
  let sending = false;
  const siteForm = $("siteForm");
  const renderRequest = () => {
    renderDetail();
    const text = messageText();
    // The extra & keeps the message on both iPhone and Android
    $("textLink").href = `sms:${PHONE}?&body=${encodeURIComponent(text)}`;
    $("emailLink").href = `mailto:${EMAIL}?subject=${encodeURIComponent(`Cleaning quote request ${reference}`)}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`;
    $("requestText").value = text;
    const same = sent?.body === requestBody();
    $("receipt").hidden = !sent;
    $("changedNote").hidden = !sent || same;
    $("requestStart").hidden = Boolean(sent) || !siteForm.hidden;
    if (sent && !sending) siteForm.hidden = same;
    $("sendBtn").textContent = sent ? "Send my updated request" : "Send my request";
  };
  $("requestBtn").addEventListener("click", () => {
    siteForm.hidden = false;
    renderRequest();
    siteForm.elements.name.focus();
  });
  document.querySelectorAll("[data-copy]").forEach((button) =>
    button.addEventListener("click", async () => {
      const receipt = button.dataset.copy === "receipt";
      const text = receipt ? $("receiptBody").innerText : messageText();
      const status = $(receipt ? "receiptStatus" : "copyStatus");
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = receipt ? "Copied." : "Copied. Paste it into your message and press send.";
        $("manualCopy").hidden = true;
      } catch {
        status.textContent = receipt
          ? "Your browser blocked copying. Take a screenshot to keep it."
          : "Your browser blocked copying. Select the text below and copy it.";
        $("manualCopy").hidden = receipt;
        if (!receipt) $("requestText").select();
      }
    })
  );

  const fieldError = (input, message) => {
    const field = input.closest(".field");
    field.classList.toggle("has-error", Boolean(message));
    field.querySelector(".field-error").textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
    return Boolean(message);
  };
  siteForm.addEventListener("change", (event) => {
    if (event.target.name === "reply") {
      $("emailField").hidden = event.target.value !== "Email";
      $("phoneField").hidden = event.target.value === "Email";
    }
  });
  // Cleared while they type. Waiting until they leave the field would move
  // the send button out from under the tap that leaves it.
  siteForm.addEventListener("input", (event) => {
    if (event.target.closest(".field.has-error")) fieldError(event.target, "");
  });

  // The request list saves it, tells repeats apart and gives the real reply time.
  // The form service takes over while the list isn't connected, or if it fails twice.
  let listFailures = 0;
  const post = async (url, body, headers) => {
    const response = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(30000) });
    if (response.ok) return response.json();
    throw Object.assign(new Error(`Status ${response.status}`), { status: response.status });
  };
  const deliver = async (contact, text) => {
    if (listFailures < 2) {
      try {
        return await post("/api/request", JSON.stringify({
          action: "request", key: requestKey, reference, contact, text, plan,
          answers: readAnswers(), shown: estimateText(),
        }), { "Content-Type": "application/json" });
      } catch (err) {
        if (![404, 405, 503].includes(err.status)) {
          listFailures += 1;
          throw err;
        }
        listFailures = 2; // not connected, so don't ask again
      }
    }
    const data = new FormData();
    const fields = {
      _subject: `Estimate request ${reference}, revision ${revision()}`,
      name: contact.name,
      reply_by: contact.reply,
      email: contact.email,
      _replyto: contact.email,
      phone: contact.phone,
      address: contact.address,
      referral_code: contact.referral,
      offers_opt_in: contact.offers ? "Yes" : "No",
      photo_marketing_consent: contact.photos ? "Yes" : "No",
      message: text,
    };
    Object.entries(fields).forEach(([name, text]) => text && data.append(name, text));
    await post(FORM_ENDPOINT, data, { Accept: "application/json" });
    return {};
  };
  siteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending || updating || sent?.body === requestBody()) return;
    const { name, phone, email, referral, offers, photoConsent, _gotcha } = siteForm.elements;
    const address = $("clientAddress"); // by id, because the address lookup renames the field
    const reply = siteForm.querySelector('input[name="reply"]:checked')?.value;
    const byEmail = reply === "Email";
    const problems = [
      [name, name.value.trim() ? "" : "Please add your name."],
      [siteForm.querySelector('input[name="reply"]'), reply ? "" : "Please choose how we should reply."],
      [phone, reply && !byEmail && phone.value.replace(/\D/g, "").length < 10 ? "Please enter your full phone number with the area code." : ""],
      [email, byEmail && !(email.value.trim() && email.validity.valid) ? "Please enter a valid email address." : ""],
    ].filter(([input, message]) => fieldError(input, message));
    if (problems.length) {
      problems[0][0].focus();
      return;
    }
    if (_gotcha.value || !photos.agreed()) return;

    const contact = {
      name: name.value.trim(),
      reply,
      email: byEmail ? email.value.trim() : "",
      phone: byEmail ? "" : phone.value.trim(),
      address: address.value.trim(),
      referral: referral.value.trim(),
      offers: offers.checked,
      photos: photoConsent.checked,
    };
    const body = requestBody();
    const need = stillNeeded();
    const told = $("detailWords").value.trim();
    const ask = [...(photos.count() || told ? [] : photos.names(need.photos).map((name) => `a photo of ${name}`)), ...(told ? [] : need.words)];
    const receipt = { revision: revision(), contact, rows: receiptRows(), ask };
    sending = true;
    $("sendError").textContent = "";
    $("sendBtn").disabled = true;
    $("sendBtn").textContent = "Sending…";
    try {
      const saved = await deliver(contact, requestText());
      // They go one at a time once the request is in, so a slow photo can't lose it
      if (saved.reference) await photos.send({ key: requestKey }, (text) => { $("sendBtn").textContent = text; });
      sent = { body, revision: saved.revision || receipt.revision, list: Boolean(saved.reference) };
      renderReceipt({ ...receipt, ...saved });
      renderPhotos();
      setStatus(2);
    } catch (err) {
      console.warn("The request was not sent:", err);
      $("sendError").textContent =
        "We couldn’t confirm that your request was sent. Your answers are still here, so please try again, or text 289-698-9281.";
    } finally {
      sending = false;
      $("sendBtn").disabled = false;
      renderRequest();
    }
    if (sent?.body === body) {
      $("receiptTitle").focus({ preventScroll: true });
      $("receipt").scrollIntoView({ block: "nearest" });
    }
  });

  // ---------- The receipt ----------
  const receiptRows = () => {
    const visit = priced() && answer.regular.find(({ frequency }) => frequency === plan);
    const others = priced() ? answer.regular.filter(({ frequency }) => frequency !== plan) : [];
    return [
      ["First visit", priced() ? firstText() : estimateText()],
      ["Extras", extrasText() || "None"],
      ["After that", visit ? regularText([visit]) : priced() && answer.regular.length ? planText() || "Not decided yet" : ""],
      [visit ? "Other choices" : "Regular visits", others.length ? regularText(others) : ""],
      ["Still to confirm", priced() ? openText() : ""],
      ["Prices", priced() ? `Estimates in Canadian dollars, ${taxText()}` : ""],
    ].filter(([, text]) => text);
  };
  // Everything we'd still have to ask, so it's only asked once
  const stillNeeded = () => {
    const open = priced() ? openItems(answer.first) : [];
    const shows = answer?.ask || [];
    return {
      photos: shows.filter((id) => id !== "size"),
      words: [
        shows.includes("size") && "roughly how many square feet it is, and the rooms to clean",
        !form.elements.area.value.trim() && "your neighbourhood or postal code",
        open.includes("somethingElse") && !form.elements.otherTask.value.trim() && "what the something else is",
        chosen("partial") && !form.elements.notes.value.trim() && "which rooms you’d like cleaned",
        open.includes("contents") && "what will still be in the home",
      ].filter(Boolean),
    };
  };
  const capital = (text) => text[0].toUpperCase() + text.slice(1);
  const renderDetail = () => {
    const need = stillNeeded();
    const canSend = Boolean(answer?.photos);
    $("detailBlock").hidden = !need.photos.length && !need.words.length;
    photos.ask(canSend ? need.photos : []);
    $("detailIntro").textContent = !need.photos.length
      ? "One thing we’d otherwise have to ask you later."
      : canSend
        ? "A photo or a few words here lets us send one flat price, with no separate visit. You can skip this if you’d rather."
        : `A few words here let us send one flat price, with no separate visit. You can also text us a photo of ${andList(photos.names(need.photos))} after you send this.`;
    $("detailWordsLabel").textContent = need.words.length
      ? `${capital(andList(need.words))}`
      : "Rather describe it?";
  };
  const renderReceipt = ({ contact, rows, ask, revision, at, replyBy, email }) => {
    const when = new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeStyle: "short", timeZone: "America/Toronto" })
      .format(at ? new Date(at) : new Date());
    const deadline = replyBy ? new Date(replyBy) : replyTime.by();
    const reach = contact.reply === "Email" ? `email ${contact.email}` : `${contact.reply.toLowerCase()} ${contact.phone}`;
    $("receiptList").replaceChildren(
      ...[["Request number", revision > 1 ? `${reference}, update ${revision}` : reference], [at ? "Saved" : "Sent", when], ...rows].map(([name, text]) =>
        make("div", {}, make("dt", { textContent: name }), make("dd", { textContent: text }))));
    $("receiptNext").textContent = `We’ll check your answers and ${reach} by ${replyTime.say(deadline)}. Nothing is booked, and the price isn’t final until we send it in writing.`;
    $("receiptEmail").hidden = email !== "accepted";
    $("receiptEmail").textContent = `We’ve emailed a copy to ${contact.email}. If you don’t see it, check your junk folder.`;
    $("receiptAsk").hidden = !ask.length;
    $("receiptAskText").textContent = `This would help us finish your price: ${andList(ask)}.`;
    $("photoLink").href = `sms:${PHONE}?&body=${encodeURIComponent(`Request ${reference}: `)}`;
  };
  // Which photos arrived, and a second try for any that didn't
  const renderPhotos = () => {
    const left = photos.waiting();
    const there = photos.count() - left;
    $("photoRetry").hidden = !photos.count();
    $("photoRetryBtn").hidden = !left || !sent.list;
    $("photoRetryText").textContent = !left
      ? `We have your ${there > 1 ? `${there} photos` : "photo"}. Only Dustless Living sees ${there > 1 ? "them, and they’re" : "it, and it’s"} deleted within 30 days.`
      : sent.list
        ? `${there} of ${photos.count()} photos arrived. Your request is safe.`
        : "Your request is in, but photos couldn’t go with it. Please text them to 289-698-9281.";
  };
  $("photoRetryBtn").addEventListener("click", async () => {
    $("photoRetryBtn").disabled = true;
    await photos.send({ key: requestKey }, (text) => { $("photoRetryText").textContent = text; });
    $("photoRetryBtn").disabled = false;
    renderPhotos();
  });
  $("printBtn").addEventListener("click", () => window.print());
  $("fixBtn").addEventListener("click", () => {
    sent.body = null; // sending again makes it an update to the same request
    renderRequest();
    siteForm.elements.name.focus();
  });
  const setStatus = (index) => {
    Array.from($("statusList").children).forEach((item, i) => {
      item.classList.toggle("is-done", i < index);
      if (i === index) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
  };

  // ---------- Moving between steps ----------
  const stepItems = Array.from(document.querySelectorAll(".est-steps li"));
  const show = (next) => {
    const first = view === next;
    view = next;
    const isResult = view === RESULT;
    if (isResult) editing = false;
    layout.dataset.view = isResult ? "result" : "step";
    form.hidden = isResult;
    $("wizardProgress").hidden = isResult;
    result.hidden = !isResult;
    steps.forEach((step, i) => step.classList.toggle("active", i === view));
    stepItems.forEach((item, i) => {
      item.classList.toggle("is-done", i < view);
      if (i === view) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    placeSummary();
    setPeek(false);
    controls.hidden = isResult;
    if (view === 1) form.querySelectorAll(".look img").forEach((photo) => { photo.loading = "eager"; });
    $("backBtn").hidden = view === 0;
    $("nextBtn").textContent = editing ? "Update my estimate" : view === RESULT - 1 ? "See my estimate" : "Next";
    if (!isResult) $("wizardStepTitle").textContent = steps[view].dataset.title;
    render();
    if (first) return;
    const title = isResult ? $("resultTitle") : $("wizardStepTitle");
    title.focus({ preventScroll: true });
    if ($("bookingForm").getBoundingClientRect().top < 0) $("bookingForm").scrollIntoView({ block: "start" });
  };
  const firstGap = () => {
    for (const field of steps[view].querySelectorAll("[data-required]")) {
      if (field.hidden) continue;
      const done = field.querySelector("input:checked:not([type=checkbox])");
      field.classList.toggle("has-error", !done);
      field.querySelector(".field-error").textContent = done ? "" : "Please choose one.";
      if (!done) return field;
    }
    return null;
  };
  const next = () => {
    const gap = chosen("unsafe") ? null : firstGap();
    if (gap) {
      gap.querySelector("input").focus({ preventScroll: true });
      gap.scrollIntoView({ block: "start" });
      return;
    }
    // Nothing more to ask about a home we can't clean safely
    show(editing || chosen("unsafe") ? RESULT : view + 1);
  };
  $("nextBtn").addEventListener("click", next);
  $("backBtn").addEventListener("click", () => {
    editing = false;
    show(view - 1);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    next();
  });
  form.addEventListener("change", (event) => {
    const field = event.target.closest(".field.has-error");
    if (field) {
      field.classList.remove("has-error");
      field.querySelector(".field-error").textContent = "";
    }
    refresh();
  });
  form.elements.area.addEventListener("input", refresh);
  form.elements.otherTask.addEventListener("input", () => { if (answer) render(); });

  // Beside the questions on a computer, behind the price button on a phone
  const narrow = window.matchMedia("(max-width: 960px)");
  const placeSummary = () => {
    const place = view === RESULT ? $("resultSummarySlot") : narrow.matches ? $("peekSlot") : layout;
    place.append(summary);
  };
  narrow.addEventListener("change", placeSummary);

  // The bar steps aside while someone types. It waits before coming back,
  // so it can't land under the tap that ended the typing.
  let typing;
  form.addEventListener("focusin", (event) => {
    if (!event.target.matches('input[type="text"], textarea')) return;
    clearTimeout(typing);
    form.parentElement.classList.add("is-typing");
  });
  form.addEventListener("focusout", () => {
    clearTimeout(typing);
    typing = setTimeout(() => form.parentElement.classList.remove("is-typing"), 300);
  });

  // The price button on phones
  const setPeek = (open) => {
    summary.classList.toggle("is-open", open);
    $("peekBtn").setAttribute("aria-expanded", String(open));
  };
  $("peekBtn").addEventListener("click", () => setPeek(!summary.classList.contains("is-open")));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !summary.classList.contains("is-open")) return;
    setPeek(false);
    $("peekBtn").focus();
  });

  // Links from other pages can choose the cleaning, such as quote.html?service=deep
  const start = {
    residential: ["service", "recurring"],
    regular: ["service", "recurring"],
    once: ["service", "once"],
    deep: ["service", "deep"],
    move: ["service", "move"],
    commercial: ["home", "office"],
    airbnb: ["home", "rental"],
  }[new URLSearchParams(window.location.search).get("service")];
  if (start) {
    choose(...start);
    if (["once", "deep", "move"].includes(start[1])) plan = "first";
  }

  show(0);
  refresh();
})();
