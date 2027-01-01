// api/estimate.js
// Works out an instant estimate for the quote page.
// Prices come from the ESTIMATE_RATES setting (JSON), so they can change
// without a code change. Nothing a visitor enters is stored or logged.

const SERVICES = ["recurring", "once", "deep", "move", "help"];
const FREQUENCIES = ["weekly", "biweekly", "monthly"];
const HOMES = ["house", "townhouse", "condo", "basement", "rental", "office", "other"];
const CONDITIONS = ["upkeep", "little", "noticeable", "heavy", "extensive", "unknown"];
const BASEMENTS = ["none", "include", "exclude", "unknown"];
const EQUIPMENT = ["both", "need-vacuum", "need-mop", "need-both", "unknown"];

const oneOf = (list, value) => (list.includes(value) ? value : null);
const wholeNumber = (value, max) =>
  Number.isInteger(value) && value >= 0 && value <= max ? value : null;

// Keep only known answers. Anything else counts as not answered.
function readAnswers(body, rates) {
  const count = (value, max) => (value === "more" ? "more" : wholeNumber(value, max));
  const sizes = [...rates.sizes.map((size) => size.id), "over-3000", "unknown"];
  const extras = {};
  for (const [id, extra] of Object.entries(rates.extras)) {
    const amount = wholeNumber(body.extras?.[id], extra.max);
    if (amount) extras[id] = amount;
  }
  return {
    area: typeof body.area === "string" ? body.area.trim().slice(0, 60) : "",
    home: oneOf(HOMES, body.home),
    size: oneOf(sizes, body.size),
    beds: count(body.beds, rates.rooms.bedsMax),
    baths: count(body.baths, rates.rooms.bathsMax),
    halfBaths: count(body.halfBaths, rates.rooms.halfMax),
    basement: oneOf(BASEMENTS, body.basement),
    partial: body.partial === true,
    secondKitchen: body.secondKitchen === true,
    service: oneOf(SERVICES, body.service),
    frequency: oneOf(FREQUENCIES, body.frequency),
    firstVisit: oneOf(["deep", "once"], body.firstVisit),
    condition: oneOf(CONDITIONS, body.condition),
    unsafe: body.unsafe === true,
    equipment: oneOf(EQUIPMENT, body.equipment),
    extras,
    steamAreas: rates.steam.on ? wholeNumber(body.steamAreas, 2) || 0 : 0,
    somethingElse: body.somethingElse === true,
  };
}

// Returns [lowest fee, highest fee], null when it has to be confirmed,
// or undefined for a postal code outside the service area
function travelFee(area, rates) {
  const code = area.toUpperCase().match(/\b[A-Z]\d[A-Z](?=\s*\d[A-Z]\d\b|\b)/)?.[0];
  if (code) return rates.travel[code];
  const place = area.toLowerCase().split(",")[0].trim().replace(/\s+/g, " ");
  return rates.travel[rates.places[place]] || null;
}

const sum = (lines) =>
  lines.reduce((total, line) => [total[0] + line.low, total[1] + line.high], [0, 0]);

// One visit, with each charge on its own line
function priceVisit(answers, type, rates, { withExtras }) {
  const size = rates.sizes.find((item) => item.id === answers.size);
  const { rooms } = rates;
  const lines = [];
  const pending = [];
  const included = [];
  const add = (id, low, high = low, amount = 1) => {
    if (high) lines.push({ id, amount, low, high });
  };

  add("base", size[type]);
  const beds = Math.max(answers.beds - rooms.bedsIncluded, 0);
  const baths = Math.max(answers.baths - rooms.bathsIncluded, 0);
  add("beds", beds * rooms.bed, beds * rooms.bed, beds);
  add("baths", baths * rooms.bath, baths * rooms.bath, baths);
  add("halfBaths", answers.halfBaths * rooms.half, answers.halfBaths * rooms.half, answers.halfBaths);

  if (withExtras) {
    for (const [id, amount] of Object.entries(answers.extras)) {
      const extra = rates.extras[id];
      if (extra.includedIn?.includes(type)) {
        included.push(id);
      } else if (extra.sizeMax && size.max > extra.sizeMax) {
        pending.push(id);
      } else {
        const price = extra.covers
          ? extra.price + Math.max(amount - extra.covers, 0) * extra.more
          : extra.price * amount;
        add(id, price, price, amount);
      }
    }
    // Steam detailing is only for deep cleans
    if (answers.steamAreas && type === "deep") {
      const price = answers.steamAreas === 2 ? rates.steam.two : rates.steam.one;
      add("steam", price, price, answers.steamAreas);
    }
    if (answers.somethingElse) pending.push("somethingElse");
  }
  if (answers.secondKitchen) pending.push("secondKitchen");

  const tools = answers.equipment || "unknown";
  add("equipment", rates.equipment[tools] ?? 0, rates.equipment[tools] ?? rates.equipment["need-both"]);

  const travel = travelFee(answers.area, rates);
  if (travel) lines.push({ id: "travel", amount: 1, low: travel[0], high: travel[1] });
  else pending.push("travel");

  const [low, high] = sum(lines);
  return { type, lines, pending, included, low, high };
}

// Reasons an instant price would only be a guess
function needsAssessment(answers, rates) {
  const reasons = [];
  if (travelFee(answers.area, rates) === undefined) reasons.push("area");
  if (answers.home === "office" || answers.home === "rental") reasons.push(answers.home);
  if (answers.home === "other") reasons.push("layout");
  if (answers.size === "unknown" || answers.size === "over-3000") reasons.push(answers.size);
  if ([answers.beds, answers.baths, answers.halfBaths].includes("more")) reasons.push("rooms");
  if (answers.condition === "heavy" || answers.condition === "extensive") reasons.push("buildup");
  return reasons;
}

// Which cleans the first visit could be, given the condition
function firstVisitTypes(answers) {
  const { service, condition, firstVisit } = answers;
  if (service === "move" || service === "deep") return [service];
  if (condition === "noticeable") return ["deep"];
  if (condition === "unknown") return ["once", "deep"];
  if (service === "recurring") return [firstVisit || "deep"];
  if (service === "help") return [condition === "little" ? "deep" : "once"];
  return ["once"];
}

function withTax(visit, rates) {
  const rate = rates.hst || 0;
  const tax = [visit.low, visit.high].map((value) => Math.round(value * rate * 100) / 100);
  return {
    ...visit,
    tax: rate ? { rate, low: tax[0], high: tax[1] } : null,
    totalLow: visit.low + tax[0],
    totalHigh: visit.high + tax[1],
  };
}

function firstVisitPrice(answers, rates) {
  const options = firstVisitTypes(answers).map((type) =>
    priceVisit(answers, type, rates, { withExtras: true })
  );
  const [standard, deep] = options;
  const visit = { ...options[options.length - 1], types: options.map((option) => option.type) };
  if (deep) {
    // Condition not known yet: show from the standard price to the deep price.
    // Anything a deep clean already covers goes into the low end of that line.
    const covered = (line) => deep.included.includes(line.id);
    const extraWork = sum(standard.lines.filter(covered))[0];
    visit.lines = deep.lines
      .filter((line) => line.id !== "steam")
      .map((line) =>
        line.id === "base" ? { ...line, low: standard.lines[0].low + extraWork } : line
      );
    [visit.low, visit.high] = sum(visit.lines);
  }
  return withTax(visit, rates);
}

// Ways to bring the price down without changing any rate
function waysToSave(answers, first, rates) {
  const changes = [];
  const { rooms } = rates;
  if (answers.equipment !== "both") changes.push(["ownTools", { equipment: "both" }]);
  if (answers.beds > rooms.bedsIncluded) changes.push(["bedroom", { beds: answers.beds - 1, partial: true }]);
  if (answers.baths > rooms.bathsIncluded) changes.push(["bathroom", { baths: answers.baths - 1, partial: true }]);
  if (answers.halfBaths > 0) changes.push(["halfBath", { halfBaths: answers.halfBaths - 1, partial: true }]);
  for (const id of Object.keys(answers.extras)) {
    changes.push([`extra:${id}`, { extras: { ...answers.extras, [id]: 0 } }]);
  }
  if (answers.steamAreas) changes.push(["extra:steam", { steamAreas: 0 }]);
  // A standard clean only suits a home without noticeable buildup
  const canBeStandard = ["upkeep", "little"].includes(answers.condition);
  if (canBeStandard && answers.service === "deep") changes.push(["standard", { service: "once" }]);
  if (canBeStandard && answers.service === "help" && first.type === "deep") {
    changes.push(["standard", { service: "once" }]);
  }
  if (canBeStandard && answers.service === "recurring" && first.type === "deep") {
    changes.push(["standardFirst", { firstVisit: "once" }]);
  }
  return changes
    .map(([id, change]) => {
      const extras = Object.fromEntries(
        Object.entries(change.extras || answers.extras).filter(([, amount]) => amount)
      );
      const next = firstVisitPrice({ ...answers, ...change, extras }, rates);
      return { id, change, save: first.totalHigh - next.totalHigh };
    })
    .filter((option) => option.save > 0);
}

function estimate(body, rates) {
  const answers = readAnswers(body || {}, rates);
  const menu = {
    extras: Object.fromEntries(
      Object.entries(rates.extras).map(([id, extra]) => [id, { price: extra.price, more: extra.more, max: extra.max }])
    ),
    equipment: rates.equipment,
    steam: rates.steam.on ? { one: rates.steam.one, two: rates.steam.two } : null,
  };
  const reply = { format: 3, rates: rates.version, menu };

  if (answers.unsafe) return { ...reply, outcome: "unavailable" };
  const reasons = needsAssessment(answers, rates);
  if (reasons.length) return { ...reply, outcome: "assessment", reasons };

  const missing = ["home", "size", "beds", "baths", "halfBaths", "service"].filter(
    (key) => answers[key] === null
  );
  if (answers.service === "recurring" && !answers.frequency) missing.push("frequency");
  if (missing.length) return { ...reply, outcome: "incomplete", missing };

  // Until the condition is chosen, price it as not sure
  const unanswered = ["condition", "equipment"].filter((key) => answers[key] === null);
  answers.condition ||= "unknown";

  const first = firstVisitPrice(answers, rates);
  const plain = (type) => {
    const { totalLow: low, totalHigh: high, lines } = withTax(
      priceVisit(answers, type, rates, { withExtras: false }),
      rates
    );
    return { low, high, lines };
  };
  const once = plain("once");
  const regular = FREQUENCIES.map((frequency) => {
    const visit = plain(frequency);
    return { frequency, ...visit, saves: Math.max(once.high - visit.high, 0) };
  });
  const size = rates.sizes.find((item) => item.id === answers.size);

  return {
    ...reply,
    outcome: "estimate",
    first,
    regular: answers.service === "move" ? [] : regular,
    once: { low: once.low, high: once.high },
    deepNeeded: answers.condition === "noticeable" && !["deep", "move"].includes(answers.service),
    suggested: answers.service === "help" ? first.types : null,
    unanswered,
    confirm: [
      answers.condition === "unknown" && "condition",
      answers.basement === "unknown" && "basement",
      answers.partial && "rooms",
      answers.beds > size.bedsUsual && "size",
    ].filter(Boolean),
    save: waysToSave(answers, first, rates),
  };
}

module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  let rates;
  try {
    rates = JSON.parse(process.env.ESTIMATE_RATES);
  } catch {
    return res.status(503).json({ error: "Prices are not set up" });
  }
  try {
    return res.status(200).json(estimate(req.body, rates));
  } catch {
    return res.status(400).json({ error: "Could not read the answers" });
  }
};
module.exports.estimate = estimate;
