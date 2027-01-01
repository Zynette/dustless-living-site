// api/request.js
// Hands a quote request, or a customer's answer to a written quote, to the
// private request list. QUOTE_INBOX_URL and QUOTE_INBOX_KEY connect the list.
// Without them this replies 503, and the page sends the request another way.
// Nothing is stored or logged here. A price from the browser is only passed on
// as what the customer saw. The list works out its own.

const { estimate } = require("./estimate.js");

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const PLANS = ["first", "weekly", "biweekly", "monthly"];
const REPLIES = ["Text", "Call", "Email"];
const SECRET = /^[A-Za-z0-9-]{20,80}$/;

// Keep only what we expect. Returns null when something needed is missing.
function readRequest(body, rates) {
  const contact = {
    name: text(body.contact?.name, 80),
    reply: REPLIES.find((way) => way === body.contact?.reply),
    phone: text(body.contact?.phone, 30),
    email: text(body.contact?.email, 120),
    address: text(body.contact?.address, 200),
    referral: text(body.contact?.referral, 40),
    offers: body.contact?.offers === true,
    photos: body.contact?.photos === true,
  };
  const reachable =
    contact.reply === "Email"
      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)
      : contact.phone.replace(/\D/g, "").length >= 10;
  const reference = text(body.reference, 10);
  const message = text(body.text, 6000);
  if (!SECRET.test(body.key) || !/^[A-Z0-9]{5,10}$/.test(reference)) return null;
  if (!contact.name || !reachable || !message) return null;
  return {
    action: "request",
    key: body.key,
    reference,
    contact,
    text: message,
    answers: body.answers && typeof body.answers === "object" ? body.answers : {},
    plan: PLANS.includes(body.plan) ? body.plan : null,
    shown: text(body.shown, 300),
    estimate: rates ? estimate(body.answers, rates) : null,
  };
}

function readMessage(body, rates) {
  if (body?.action === "request") return readRequest(body, rates);
  if (!SECRET.test(body?.token)) return null;
  if (body.action === "quote") return { action: "quote", token: body.token };
  if (body.action === "answer" && ["accept", "no"].includes(body.answer)) {
    return { action: "answer", token: body.token, answer: body.answer };
  }
  return null;
}

module.exports = async (req, res, env = process.env) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const { QUOTE_INBOX_URL, QUOTE_INBOX_KEY } = env;
  if (!QUOTE_INBOX_URL || !QUOTE_INBOX_KEY) {
    return res.status(503).json({ error: "The request list is not connected" });
  }
  let rates = null;
  try {
    rates = JSON.parse(env.ESTIMATE_RATES);
  } catch {
    // A request can still come in without a price
  }
  let message = null;
  try {
    if (JSON.stringify(req.body).length < 20000) message = readMessage(req.body, rates);
  } catch {
    // Handled below, like any request we can't read
  }
  if (!message) return res.status(400).json({ error: "Could not read the request" });
  if (message.action === "request" && (message.answers.unsafe === true || message.estimate?.outcome === "unavailable")) {
    return res.status(422).json({ error: "We can't take this one on" });
  }
  try {
    const reply = await fetch(QUOTE_INBOX_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...message, inboxKey: QUOTE_INBOX_KEY }),
      signal: AbortSignal.timeout(25000),
    });
    const { ok, error, ...result } = await reply.json();
    if (!ok) return res.status(error === "gone" ? 404 : 502).json({ error: "The request list could not save this" });
    return res.status(200).json(result);
  } catch {
    return res.status(502).json({ error: "The request list did not answer" });
  }
};
