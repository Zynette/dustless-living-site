// api/estimate.js
// Works out an instant estimate for the quote page.
// Prices come from the ESTIMATE_RATES setting (JSON), so they can change
// without a code change. Nothing a visitor enters is stored or logged.

const SERVICES = ["recurring", "once", "deep", "move", "help"];
const FREQUENCIES = ["weekly", "biweekly", "monthly"];
// Extras someone can ask for on every regular visit. The rest are for the first visit only.
const REPEATABLE = ["oven", "fridge", "microwave", "windows", "baseboards", "pethair", "linens"];
const HOMES = ["house", "townhouse", "condo", "basement", "rental", "office", "other"];
const CONDITIONS = ["upkeep", "little", "noticeable", "heavy", "extensive", "unknown"];
const BASEMENTS = ["none", "include", "exclude", "unknown"];
const EQUIPMENT = ["both", "need-vacuum", "need-mop", "need-both", "unknown"];
// What they picked from the example photos for each part of the home.
// "skip" is a part they don't want cleaned.
const AREAS = ["kitchen", "bathroom", "floors"];
const LOOKS = ["kept", "lived", "buildup", "heavy", "unknown", "skip"];

const oneOf = (list, value) => (list.includes(value) ? value : null);
const wholeNumber = (value, max) =>
  Number.isInteger(value) && value >= 0 && value <= max ? value : null;

// The part that needs the most work decides, so nobody has to sum up their whole home.
// null means there's still a part to answer.
function conditionFrom(looks) {
  const seen = AREAS.map((area) => looks[area]).filter((look) => look !== "skip");
  const heavy = seen.filter((look) => look === "heavy").length;
  if (heavy) return heavy > 1 ? "extensive" : "heavy";
  if (seen.includes("buildup")) return "noticeable";
  if (!seen.length || seen.includes(null)) return null;
  if (seen.includes("unknown")) return "unknown";
  return seen.includes("lived") ? "little" : "upkeep";
}

// Keep only known answers. Anything else counts as not answered.
function readAnswers(body, rates) {
  const count = (value, max) => (value === "more" ? "more" : wholeNumber(value, max));
  const sizes = [...rates.sizes.map((size) => size.id), "over-3000", "unknown"];
  const extras = {};
  for (const [id, extra] of Object.entries(rates.extras)) {
    const amount = wholeNumber(body.extras?.[id], extra.max);
    if (amount) extras[id] = amount;
  }
  const looks = body.looks && Object.fromEntries(AREAS.map((area) => [area, oneOf(LOOKS, body.looks[area])]));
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
    firstVisit: oneOf(["deep", "once"], body.firstVisit),
    looks: looks || {},
    condition: looks ? conditionFrom(looks) : oneOf(CONDITIONS, body.condition),
    unsafe: body.unsafe === true,
    spots: body.spots === true, // dark spots that could be mould
    blocked: body.blocked === true, // rooms that are hard to walk through
    petHair: body.petHair === true, // a lot of it, in most rooms
    contents: body.contents === true, // a move, but the home won't be empty
    equipment: oneOf(EQUIPMENT, body.equipment),
    parking: body.parking === true,
    extras,
    everyVisit: REPEATABLE.filter((id) => extras[id] && body.everyVisit?.includes?.(id)),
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

// An extra's price, or null when a home this size needs its own price
function extraPrice(extra, amount, size) {
  if (extra.sizeMax && size.max > extra.sizeMax) return null;
  return extra.covers
    ? extra.price + Math.max(amount - extra.covers, 0) * extra.more
    : extra.price * amount;
}

// One visit, with each charge on its own line. "pending" is work that has no price yet.
function priceVisit(answers, type, rates) {
  const size = rates.sizes.find((item) => item.id === answers.size);
  const regular = FREQUENCIES.includes(type);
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

  for (const [id, amount] of Object.entries(answers.extras)) {
    if (regular && !answers.everyVisit.includes(id)) continue;
    const extra = rates.extras[id];
    if (extra.includedIn?.includes(type)) {
      included.push(id);
      continue;
    }
    const price = extraPrice(extra, amount, size);
    if (price === null) pending.push(id);
    else add(id, price, price, amount);
  }
  // Steam detailing is only for deep cleans
  if (answers.steamAreas && type === "deep") {
    const price = answers.steamAreas === 2 ? rates.steam.two : rates.steam.one;
    add("steam", price, price, answers.steamAreas);
  }
  if (answers.somethingElse && !regular) pending.push("somethingElse");
  if (answers.secondKitchen) pending.push("secondKitchen");

  const tools = answers.equipment || "unknown";
  add("equipment", rates.equipment[tools] ?? 0, rates.equipment[tools] ?? rates.equipment["need-both"]);

  const travel = travelFee(answers.area, rates);
  if (travel) lines.push({ id: "travel", amount: 1, low: travel[0], high: travel[1] });
  else pending.push("travel");
  if (answers.parking) pending.push("parking");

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
  if (answers.spots) reasons.push("spots");
  if (answers.blocked) reasons.push("blocked");
  return reasons;
}

// Where a photo or a few words would settle the price. Most homes don't need any.
function worthShowing(answers, reasons) {
  return [
    ...AREAS.filter((area) => ["heavy", "unknown"].includes(answers.looks[area])),
    ...["spots", "blocked"].filter((reason) => reasons.includes(reason)),
    answers.petHair && "petHair",
    answers.secondKitchen && "secondKitchen",
    ["office", "rental", "layout"].some((reason) => reasons.includes(reason)) && "rooms",
    ["unknown", "over-3000", "rooms"].some((reason) => reasons.includes(reason)) && "size",
  ].filter(Boolean);
}

// Which cleans the first visit could be, and why.
// "other" is a clean they can switch to. Regular visits never set the first price.
function firstVisitPlan({ service, condition, firstVisit }) {
  if (service === "move") return { types: ["move"], reason: "empty" };
  if (service === "deep") return { types: ["deep"], reason: "asked" };
  if (condition === "noticeable") return { types: ["deep"], reason: "buildup" };
  if (condition === "unknown") return { types: ["once", "deep"], reason: "unsure" };
  const recommended = condition === "little" ? "deep" : "once";
  const type = firstVisit || (service === "once" ? "once" : recommended);
  return {
    types: [type],
    reason: condition === "little" ? "extra" : "light",
    other: type === "deep" ? "once" : "deep",
  };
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
  const { types, reason } = firstVisitPlan(answers);
  const options = types.map((type) => priceVisit(answers, type, rates));
  const [standard, deep] = options;
  const visit = { ...options[options.length - 1], types, reason };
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
    visit.pending = [...new Set([...standard.pending, ...deep.pending])];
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
  if (canBeStandard && first.type === "deep") {
    changes.push(["standard", answers.service === "deep" ? { service: "once", firstVisit: "once" } : { firstVisit: "once" }]);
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
  const reply = { format: 4, rates: rates.version, menu };

  if (answers.unsafe) return { ...reply, outcome: "unavailable" };
  const reasons = needsAssessment(answers, rates);
  const ask = worthShowing(answers, reasons);
  if (reasons.length) return { ...reply, outcome: "assessment", reasons, ask };

  const missing = ["home", "size", "beds", "baths", "halfBaths", "service"].filter(
    (key) => answers[key] === null
  );
  if (missing.length) return { ...reply, outcome: "incomplete", missing };

  const unsure = answers.condition === "unknown" || Object.values(answers.looks).includes("unknown");
  // Until the condition is chosen, price it as not sure
  const unanswered = ["condition", "equipment"].filter((key) => answers[key] === null);
  answers.condition ||= "unknown";

  const size = rates.sizes.find((item) => item.id === answers.size);
  // Answers that could still change the price of every visit
  const confirm = [
    answers.equipment === null || answers.equipment === "unknown" ? "equipment" : null,
    answers.basement === "unknown" ? "basement" : null,
    answers.partial ? "rooms" : null,
    answers.beds > size.bedsUsual ? "size" : null,
    answers.petHair ? "petHair" : null,
    answers.contents && answers.service === "move" ? "contents" : null,
  ].filter(Boolean);
  const first = firstVisitPrice(answers, rates);
  const { other } = firstVisitPlan(answers);

  return {
    ...reply,
    outcome: "estimate",
    ask,
    first: { ...first, confirm: unsure || answers.condition === "unknown" ? ["condition", ...confirm] : confirm },
    other: other ? firstVisitPrice({ ...answers, service: "recurring", firstVisit: other }, rates) : null,
    regular:
      answers.service === "move"
        ? []
        : FREQUENCIES.map((frequency) => ({
            frequency,
            ...withTax(priceVisit(answers, frequency, rates), rates),
            confirm,
          })),
    // What each chosen extra would add to every regular visit. null needs its own price.
    repeat: REPEATABLE.filter((id) => answers.extras[id]).map((id) => ({
      id,
      price: extraPrice(rates.extras[id], answers.extras[id], size),
    })),
    unanswered,
    save: waysToSave(answers, first, rates),
  };
}

module.exports = (req, res, env = process.env) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  let rates;
  try {
    rates = JSON.parse(env.ESTIMATE_RATES);
  } catch {
    return res.status(503).json({ error: "Prices are not set up" });
  }
  try {
    // Photos can only be sent once the private request list is connected
    const photos = Boolean(env.QUOTE_INBOX_URL && env.QUOTE_INBOX_KEY);
    return res.status(200).json({ ...estimate(req.body, rates), photos });
  } catch {
    return res.status(400).json({ error: "Could not read the answers" });
  }
};
module.exports.estimate = estimate;
