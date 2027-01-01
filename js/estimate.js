// Instant estimate on the quote page.
// Prices come from /api/estimate. Answers stay in this page's memory only.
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
  let pricesDown = false;
  let steamOffered = false;

  // The same reference on every try, so a repeat is easy to spot
  const reference = Array.from(
    crypto.getRandomValues(new Uint8Array(5)),
    (byte) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[byte % 32]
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
  const checkedAlso = () =>
    Array.from(form.querySelectorAll('input[name="also"]:checked'), (input) => input.value);

  const readAnswers = () => ({
    area: form.elements.area.value.trim(),
    home: value("home"),
    size: value("size"),
    beds: number("beds"),
    baths: number("baths"),
    halfBaths: number("halfBaths"),
    basement: $("basementField").hidden ? null : value("basement"),
    partial: Boolean(chosen("partial")),
    secondKitchen: checkedAlso().includes("Second kitchen"),
    service: value("service"),
    frequency: value("service") === "recurring" ? value("frequency") : null,
    firstVisit: value("firstVisit"),
    condition: value("condition"),
    unsafe: Boolean(chosen("unsafe")),
    equipment: value("equipment"),
    extras: Object.fromEntries(
      extraRows.map((row) => [row.dataset.extra, extraAmount(row)]).filter(([, amount]) => amount)
    ),
    steamAreas: steamOffered && !$("steamExtra").hidden ? Number(value("steamAreas")) : 0,
    somethingElse: Boolean(chosen("somethingElse")),
  });

  // ---------- Prices ----------
  const cache = new Map();
  let latest = 0;
  let waiting;
  const askForPrice = async () => {
    const ticket = ++latest;
    const key = JSON.stringify(readAnswers());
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
      if (ticket !== latest) return;
      answer = cache.get(key);
      pricesDown = false;
    } catch (err) {
      if (ticket !== latest) return;
      console.warn("The estimate could not load:", err);
      answer = null;
      pricesDown = true;
    }
    summary.removeAttribute("aria-busy");
    render();
  };
  const refresh = () => {
    syncQuestions();
    summary.setAttribute("aria-busy", "true");
    clearTimeout(waiting);
    waiting = setTimeout(askForPrice, 120);
  };

  // ---------- Questions that depend on other answers ----------
  const syncQuestions = () => {
    const home = value("home");
    const service = value("service");
    const condition = value("condition");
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

    const canStartStandard = ["upkeep", "little"].includes(condition);
    const regular = service === "recurring" && Boolean(condition);
    const mustBeDeep = condition === "noticeable" && ["recurring", "once", "help"].includes(service);
    $("firstVisitTip").hidden = !(mustBeDeep || (regular && canStartStandard));
    $("firstVisitField").hidden = mustBeDeep;
    $("firstVisitText").textContent = mustBeDeep
      ? service === "recurring"
        ? "With noticeable buildup, the first visit needs to be a deep clean. After that, regular visits keep it up at the lower price."
        : "With noticeable buildup, this needs to be a deep clean. A standard clean wouldn’t get through it."
      : "How would you like to start? We recommend a deep clean for the first visit, so regular visits can keep it up.";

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
  const OFTEN = { weekly: "Weekly", biweekly: "Every two weeks", monthly: "Monthly" };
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
  const PENDING = {
    travel: "Travel fee. We’ll work it out from your location.",
    secondKitchen: "Second kitchen, priced separately",
    baseboards: "Detailed baseboards for a home this size",
    somethingElse: "The something else you added",
  };
  const CONFIRM = {
    condition: "The condition. A few photos will settle it.",
    basement: "Whether to include the basement",
    rooms: "Which rooms to clean",
    size: "The size. That’s a lot of bedrooms for the size you picked.",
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
    if (pricesDown) {
      const row = chosen("service")?.closest("label").querySelector("em");
      return {
        kind: "down",
        title: row ? `F${row.textContent.slice(1)}` : "",
        sub: "We can’t load your exact price right now. You can try again, or send your answers and we’ll price it for you.",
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
    if (answer.outcome === "unavailable") return { kind: "unavailable", title: "We can’t take this one on", sub: NOT_SAFE };
    if (answer.outcome === "assessment") {
      return answer.reasons.includes("area")
        ? { kind: "assessment", title: "That’s outside our usual area", sub: "We clean in Hamilton and Burlington. If the postal code is a typo, please fix it. If not, send your answers and we’ll tell you if we can fit it in." }
        : { kind: "assessment", title: "Let’s take a closer look", sub: ASSESSMENT };
    }
    const { first } = answer;
    const regular = value("service") === "recurring";
    return {
      kind: "estimate",
      title: span(first.totalLow, first.totalHigh),
      sub: `${firstSentence(first.types)}${regular ? ", first visit" : ""}`,
      tax: first.tax ? "Tax included" : "Before any applicable tax",
      then: regular ? answer.regular.find((visit) => visit.frequency === value("frequency")) : null,
    };
  };

  const render = () => {
    if (answer?.menu) syncPriceLabels(answer.menu);
    syncQuestions();
    const now = describe();
    const first = answer?.first;
    const open = first && (first.pending.length || answer.unanswered.length);
    summary.dataset.kind = now.kind;
    $("sumLabel").textContent =
      now.kind !== "estimate" ? "Your estimate" : open ? "Your estimate so far" : "Estimated total";
    $("sumPrice").textContent = now.title;
    $("sumSub").textContent = now.sub;
    $("peekPrice").textContent =
      { estimate: now.title, assessment: "Needs a look", unavailable: "Not available", down: now.title || "Try again" }[now.kind] || "–";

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
          make("strong", { textContent: `${span(now.then.low, now.then.high)} a visit` })));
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
          make("dt", { textContent: open ? "So far" : "Estimated total" }),
          make("dd", { textContent: now.title })));
      const details = make("details", { className: "est-more", open: true }, make("summary", { textContent: "What makes up the price" }), table);
      const toConfirm = [
        ...first.pending.map((id) => PENDING[id]),
        ...answer.confirm.map((id) => CONFIRM[id]),
      ];
      body.push(details);
      if (toConfirm.length) {
        body.push(make("div", { className: "est-pending" },
          make("p", { textContent: "Still to confirm" }), list(toConfirm)));
      }
      const last = first.types[first.types.length - 1];
      body.push(make("details", { className: "est-more" },
        make("summary", { textContent: "What’s included" }),
        list(INCLUDED[last], "est-included"),
        make("p", { className: "est-note", textContent: "Insides of appliances, cabinets and closets are extra." })));
      body.push(make("p", { className: "est-fine", textContent: `${now.tax}. This is a preliminary estimate. We review your home’s details and confirm the price in writing before you book.` }));
    }
    $("sumBody").replaceChildren(...body);
    if (view === RESULT) renderResult(now);
  };

  const renderResult = (now) => {
    const priced = now.kind === "estimate";
    const gone = now.kind === "unavailable";
    $("resultTitle").textContent = priced ? "Here’s your estimate" : gone ? "Thank you for telling us" : "Thanks, that helps";
    $("resultIntro").textContent = priced
      ? answer.suggested
        ? `From your answers, we’d suggest a ${firstSentence(answer.suggested).toLowerCase()}.`
        : answer.deepNeeded
          ? "With the buildup you described, this is priced as a deep clean."
          : ""
      : gone
        ? "If you ticked that box by mistake, go back and change it."
        : "Send us your answers and we’ll ask for a few photos or a quick visit, then give you one flat price.";
    $("resultIntro").hidden = !$("resultIntro").textContent;
    $("requestBlock").hidden = gone;
    $("budgetBlock").hidden = !priced;
    renderRegular(priced);
    if (priced) renderSavings();
    renderAnswers();
    renderRequest();
  };

  // Ongoing prices, compared with a one-time standard clean of the same home
  const renderRegular = (priced) => {
    const visits = priced ? answer.regular : [];
    $("regularBlock").hidden = !visits.length;
    if (!visits.length) return;
    const regular = value("service") === "recurring";
    $("regularTitle").textContent = regular ? "Your regular visits" : "Keep it that way";
    $("regularIntro").textContent = `For this home, a one-time standard clean is ${span(answer.once.low, answer.once.high)}. Regular visits cost less because there’s less to do each time.`;
    $("regularOptions").replaceChildren(
      ...visits.map((visit) => {
        const input = make("input", { type: "radio", name: "interest", value: visit.frequency });
        input.checked = visit.frequency === (regular ? value("frequency") : interest);
        input.addEventListener("change", () => {
          if (regular) {
            form.querySelector(`input[name="frequency"][value="${visit.frequency}"]`).checked = true;
            refresh();
          } else {
            interest = visit.frequency;
            renderRequest();
          }
        });
        return make("label", { className: "sq-row est-row" }, input,
          make("span", {},
            make("strong", { textContent: OFTEN[visit.frequency] }),
            make("small", { textContent: visit.saves ? `${dollars(visit.saves)} less than a one-time standard clean` : "Standard clean" }),
            make("em", { textContent: span(visit.low, visit.high) })));
      })
    );
    $("regularNote").textContent = `These are per visit, once the home is in maintained shape, and include the same travel and equipment. Extras aren’t included.${regular ? "" : " Picking one just tells us you’re interested. It doesn’t reserve any dates."}`;
  };
  let interest = null;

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
      standard: "Switch to a standard clean",
      standardFirst: "Start with a standard clean instead",
    }[option.id];
  };
  const choose = (name, picked) => {
    const input = form.querySelector(`input[name="${name}"][value="${picked}"]`);
    if (input) input.checked = true;
  };
  const snapshot = () => ({
    inputs: Array.from(form.elements).filter((input) => "checked" in input).map((input) => [input, input.checked]),
    counts: Array.from(form.querySelectorAll("output"), (output) => [output, output.value]),
  });
  let undo = null;
  const renderSavings = () => {
    const limit = Number($("budget").value.replace(/\D/g, ""));
    const total = answer.first.totalHigh;
    $("budgetStatus").textContent = !limit
      ? ""
      : total <= limit
        ? `Your estimate fits within ${dollars(limit)}.`
        : `Your estimate is ${dollars(total - limit)} over ${dollars(limit)}.`;
    $("savings").replaceChildren(
      ...answer.save.map((option) => {
        const button = make("button", { type: "button", className: "btn btn-soft", textContent: "Apply" });
        button.setAttribute("aria-label", `${saveName(option)}, saves ${dollars(option.save)}`);
        button.addEventListener("click", () => {
          undo = snapshot();
          for (const [name, next] of Object.entries(option.change)) {
            if (name === "partial") form.elements.partial.checked = true;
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
          make("span", {}, make("strong", { textContent: saveName(option) }), make("small", { textContent: `Saves ${dollars(option.save)}` })),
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
    extraRows.forEach((row) => {
      const stepper = row.querySelector(".sq-stepper");
      if (stepper) stepper.hidden = !row.querySelector("input").checked;
    });
    undo = null;
    $("undoRow").hidden = true;
    refresh();
  });
  ["budget", "priorities"].forEach((id) =>
    $(id).addEventListener("input", () => {
      if (answer?.first) renderSavings();
      renderRequest();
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

  const serviceText = () =>
    value("service") === "recurring" ? `Regular cleaning, ${label("frequency").toLowerCase()}` : label("service");

  const renderAnswers = () => {
    const rows = [
      ["Home", 0, [form.elements.area.value.trim(), label("home"), label("size"), value("beds") === "0" ? "Studio" : `${label("beds")} bed`, `${label("baths")} full bath`, value("halfBaths") !== "0" && `${label("halfBaths")} half bath`]],
      ["Cleaning", 1, [serviceText(), label("condition"), label("equipment")]],
      ["Extras and notes", 2, [extrasText() || "No extras", form.elements.notes.value.trim()]],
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

  const estimateText = () => {
    if (!answer?.first) return answer?.outcome === "assessment" ? "Needs an assessment" : "Not shown";
    const { first } = answer;
    const regular = value("service") === "recurring" && answer.regular.find((visit) => visit.frequency === value("frequency"));
    return `${span(first.totalLow, first.totalHigh)} for the ${firstSentence(first.types).toLowerCase()}` +
      (regular ? `, then ${span(regular.low, regular.high)} ${label("frequency").toLowerCase()}` : "") +
      (first.tax ? " (tax included)" : " (before tax)");
  };

  // Plain labelled lines, easy to read in a text, an email or a message
  const requestText = () => {
    const oneLine = (text) => text.replace(/\s*\n\s*/g, " / ").trim();
    const interested = interest && value("service") !== "recurring" ? OFTEN[interest] : "";
    const lines = [
      ["Area", form.elements.area.value.trim() || "Not given"],
      ["Home", label("home")],
      ["Basement", $("basementField").hidden ? "" : label("basement")],
      ["Size", label("size")],
      ["Only some rooms", chosen("partial") ? "Yes" : ""],
      ["Bedrooms", label("beds")],
      ["Full bathrooms", label("baths")],
      ["Half bathrooms", label("halfBaths")],
      ["Also clean", checkedAlso().join("; ")],
      ["Cleaning", serviceText()],
      ["First visit", !$("firstVisitTip").hidden && !$("firstVisitField").hidden ? label("firstVisit") : ""],
      ["Condition", label("condition")],
      ["Vacuum and mop", label("equipment")],
      ["Extras", extrasText() || "None"],
      ["Also interested in", interested ? `${interested} visits` : ""],
      ["Budget", $("budget").value.replace(/\D/g, "") && `$${$("budget").value.replace(/\D/g, "")}`],
      ["Priority areas", oneLine($("priorities").value)],
      ["Notes", oneLine(form.elements.notes.value)],
      ["Estimate shown", estimateText()],
      ["Still to confirm", answer?.first ? answer.first.pending.map((id) => ({ travel: "travel", secondKitchen: "second kitchen", baseboards: "baseboards", somethingElse: "something else" })[id]).join("; ") : ""],
      ["Reference", `${reference}, format 3`],
    ].filter(([, text]) => text);
    return `Dustless Living estimate request\n${lines.map(([name, text]) => `${name}: ${text}`).join("\n")}`;
  };

  const messageText = () => `Hi, I’d like a confirmed quote please.\n\n${requestText()}`;

  // ---------- Sending the request ----------
  let sending = false;
  let sentText = null;
  const method = () => document.querySelector('input[name="method"]:checked')?.value || null;
  const renderRequest = () => {
    const text = messageText();
    // The extra & keeps the message on both iPhone and Android
    $("textLink").href = `sms:${PHONE}?&body=${encodeURIComponent(text)}`;
    $("emailLink").href = `mailto:${EMAIL}?subject=${encodeURIComponent("Cleaning quote request")}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`;
    $("requestText").value = text;
    document.querySelectorAll("[data-method]").forEach((panel) => {
      panel.hidden = panel.dataset.method !== method();
    });
    const alreadySent = sentText !== null && sentText === requestText();
    if (alreadySent) $("siteForm").hidden = true;
    $("sentNote").hidden = !(alreadySent && method() === "site");
    $("sendBtn").textContent = sentText === null ? "Send my request" : "Send my updated request";
  };
  $("requestBtn").addEventListener("click", () => {
    $("requestStart").hidden = true;
    $("requestPanel").hidden = false;
    renderRequest();
    $("requestTitle").focus({ preventScroll: true });
    $("requestPanel").scrollIntoView({ block: "nearest" });
  });
  document.querySelectorAll('input[name="method"]').forEach((input) =>
    input.addEventListener("change", () => {
      $("copyStatus").textContent = "";
      $("manualCopy").hidden = true;
      renderRequest();
    })
  );
  document.querySelectorAll("[data-copy]").forEach((button) =>
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(messageText());
        $("copyStatus").textContent = "Copied. Paste it into your message and press send.";
        $("manualCopy").hidden = true;
      } catch {
        $("copyStatus").textContent = "Your browser blocked copying. Select the text below and copy it.";
        $("manualCopy").hidden = false;
        $("requestText").focus();
        $("requestText").select();
      }
    })
  );

  const siteForm = $("siteForm");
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
    if (event.target.closest(".field.has-error")) fieldError(event.target, "");
  });
  siteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending || sentText === requestText()) return;
    const { name, phone, email, terms, referral, offers, photoConsent, _gotcha } = siteForm.elements;
    const address = $("clientAddress"); // by id, because the address lookup renames the field
    const reply = siteForm.querySelector('input[name="reply"]:checked')?.value;
    const problems = [
      [name, name.value.trim() ? "" : "Please add your name."],
      [siteForm.querySelector('input[name="reply"]'), reply ? "" : "Please choose how we should reply."],
      [phone, reply && reply !== "Email" && phone.value.replace(/\D/g, "").length < 10 ? "Please enter your full phone number with the area code." : ""],
      [email, reply === "Email" && !(email.value.trim() && email.validity.valid) ? "Please enter a valid email address." : ""],
      [terms, terms.checked ? "" : "Please agree to the Terms & Conditions to continue."],
    ].filter(([input, message]) => fieldError(input, message));
    if (problems.length) {
      problems[0][0].focus();
      return;
    }
    if (_gotcha.value) return;

    const request = requestText();
    const yes = (box) => (box.checked ? "Yes" : "No");
    const data = new FormData();
    data.append("_subject", `Estimate request ${reference}`);
    data.append("name", name.value.trim());
    data.append("reply_by", reply);
    if (reply === "Email") {
      data.append("email", email.value.trim());
      data.append("_replyto", email.value.trim());
    } else data.append("phone", phone.value.trim());
    if (address.value.trim()) data.append("address", address.value.trim());
    if (referral.value.trim()) data.append("referral_code", referral.value.trim());
    data.append("offers_opt_in", yes(offers));
    data.append("photo_marketing_consent", yes(photoConsent));
    data.append("message", request);

    sending = true;
    $("sendError").textContent = "";
    $("sendBtn").disabled = true;
    $("sendBtn").textContent = "Sending…";
    try {
      const response = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      sentText = request;
      setStatus(2);
      renderRequest();
      $("sentTitle").focus({ preventScroll: true });
      $("sentNote").scrollIntoView({ block: "nearest" });
    } catch (err) {
      console.warn("The request was not sent:", err);
      $("sendError").textContent =
        "We couldn’t confirm that your request was sent. Your answers are still here, so please try again, or text 289-698-9281.";
    } finally {
      sending = false;
      $("sendBtn").disabled = false;
      if (sentText === null) $("sendBtn").textContent = "Send my request";
    }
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
  if (start) choose(...start);

  show(0);
  refresh();
})();
