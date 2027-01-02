// Shows one written quote and sends back the customer's answer.
// The code after # picks the quote. Browsers never send that part to the website's server logs.
// Opening the page changes nothing. Only the two buttons do.
(() => {
  const $ = (id) => document.getElementById(id);
  const token = window.location.hash.slice(1);
  const ask = async (message) => {
    const response = await fetch("/api/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ...message }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Object.assign(new Error(`Status ${response.status}`), { status: response.status });
    return (await response.json()).quote;
  };
  const STATE = {
    accepted: (quote) => quote.kind === "change"
      ? "You agreed to this change. Thank you. This is your new total."
      : quote.kind === "plan"
      ? "You accepted this plan. We’ll get in touch to agree on your days."
      : "You accepted this quote. We’ll get in touch to agree on a day. It’s booked once that’s set, your deposit is in and we confirm it in writing.",
    no: (quote) => quote.kind === "change"
      ? "You said no to this change. Your accepted quote and its price stay exactly as they are."
      : "You said no thanks to this one. If you change your mind, text us.",
    replaced: () => "This quote was replaced by a newer one. Please use the link in our latest message, or text us if you don’t have it.",
    changing: () => "You sent us new answers, so we’re updating this quote. We’ll send you a new one.",
    closed: () => "This quote is closed. Text us and we’ll send you an up-to-date one.",
  };
  const show = (quote) => {
    const items = (list) => list.map((text) => Object.assign(document.createElement("li"), { textContent: text }));
    $("quoteTitle").textContent = quote.title;
    $("quoteStatus").textContent = STATE[quote.state]?.(quote) || `Quote ${quote.reference}. Good until ${quote.goodUntil}.`;
    $("quoteTotal").textContent = quote.total;
    $("quoteHome").textContent = quote.home || "";
    $("quoteIncluded").replaceChildren(...items(quote.included));
    $("quoteNotes").replaceChildren(...items(quote.notes));
    $("quoteLines").replaceChildren(
      ...quote.lines.map(([name, amount]) => {
        const row = document.createElement("div");
        row.append(
          Object.assign(document.createElement("dt"), { textContent: name }),
          Object.assign(document.createElement("dd"), { textContent: amount })
        );
        return row;
      })
    );
    $("askLink").href = `sms:+12896989281?&body=${encodeURIComponent(`Quote ${quote.reference}: `)}`;
    $("quoteBody").hidden = false;
    // A change to a visit that's already agreed
    if (quote.kind === "change") {
      $("includedTitle").textContent = "What you’d get";
      $("answerNote").textContent = "Your accepted quote stays the same unless you agree to this.";
      $("agreeText").textContent = "I approve this change and the new total";
      $("acceptBtn").textContent = "Agree to the change";
      $("noBtn").textContent = "No, keep it as it was";
    }
    $("quoteAnswer").hidden = quote.state !== "open";
  };
  const problem = (err) => {
    console.warn("The quote could not load:", err);
    $("quoteStatus").textContent = err.status === 400 || err.status === 404
      ? "We can’t find that quote. Please use the link in our latest message, or text us."
      : "We can’t load your quote right now. Please try again in a few minutes, or text us.";
  };
  let busy = false;
  const answer = async (choice) => {
    if (busy) return;
    if (choice === "accept" && !$("agree").checked) {
      $("answerError").textContent = "Please tick the box first.";
      $("agree").focus();
      return;
    }
    busy = true;
    $("answerError").textContent = "";
    [$("acceptBtn"), $("noBtn")].forEach((button) => { button.disabled = true; });
    try {
      show(await ask({ action: "answer", answer: choice }));
      $("quoteTitle").focus();
    } catch (err) {
      console.warn("The answer was not sent:", err);
      $("answerError").textContent = "We couldn’t confirm that your answer was sent. Please try again, or text 289-698-9281.";
    }
    busy = false;
    [$("acceptBtn"), $("noBtn")].forEach((button) => { button.disabled = false; });
  };
  $("acceptBtn").addEventListener("click", () => answer("accept"));
  $("noBtn").addEventListener("click", () => answer("no"));
  ask({ action: "quote" }).then(show, problem);
  // A different link opened in the same tab only changes the part after the #
  window.addEventListener("hashchange", () => window.location.reload());
})();
