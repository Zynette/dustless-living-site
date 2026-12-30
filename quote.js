// Quote request page. Nothing here is saved or sent until the visitor chooses to.
// The message layout (labels, order and values) is a fixed format, so keep it stable.
(() => {
  "use strict";
  const PHONE = "+12896989281";
  const $ = (id) => document.getElementById(id);
  const homeForm = $("home-form");
  const emailForm = $("email-form");
  const draft = $("draft");

  const LINES = {
    area: "Area", service: "Visit", size: "Size", beds: "Bedrooms",
    baths: "Full baths", half: "Half baths", condition: "Condition",
  };
  const ASK = {
    area: "Add your neighbourhood or the first 3 characters of your postal code.",
    service: "Choose the kind of cleaning.",
    beds: "Choose the number of bedrooms. A studio counts.",
    baths: "Choose the number of full bathrooms.",
    condition: "Choose the closest match. “Not sure yet” is fine.",
  };

  // One line of plain text: no line breaks that could look like another field, and no broken emoji halves.
  const oneLine = (value) =>
    value
      .replace(/\p{Surrogate}/gu, "")
      .replace(/[\s\u0085\u2028\u2029]+/g, " ")
      .trim();

  const chosen = (name) => {
    const input = homeForm.querySelector(`input[name="${name}"]:checked`);
    if (!input) return "";
    return input.value === "more" ? $(`${name}-count`).value : input.value;
  };

  const readJob = () => ({
    area: oneLine($("area").value),
    service: chosen("service"),
    size: $("size").value,
    beds: chosen("beds"),
    baths: chosen("baths"),
    half: chosen("half"),
    condition: chosen("condition"),
    extras: [...document.querySelectorAll("#extras input:checked")].map((el) => el.value),
    notes: oneLine($("notes").value),
  });

  const buildMessage = (job) => {
    const lines = ["Dustless Living · Quote request"];
    for (const [key, label] of Object.entries(LINES)) lines.push(`${label}: ${job[key] || "Not provided"}`);
    lines.push(`Extras: ${job.extras.join(" / ") || "None"}`);
    if (job.notes) lines.push(`Notes: ${job.notes}`);
    return lines.join("\n");
  };

  const buildRecap = (job) => {
    const count = (n, word) => `${n} ${word}${n === "1" ? "" : "s"}`;
    const parts = [job.area, job.service.toLowerCase()];
    if (job.beds) parts.push(job.beds === "0" ? "Studio" : count(job.beds, "bedroom"));
    if (job.baths) parts.push(count(job.baths, "full bath"));
    if (Number.parseInt(job.half, 10) > 0) parts.push(count(job.half, "half bath"));
    parts.push(job.condition.toLowerCase());
    if (job.extras.length) parts.push(count(String(job.extras.length), "extra"));
    return parts.filter(Boolean).join(", ");
  };

  const setStatus = (el, text, bad = false) => {
    el.textContent = text;
    el.classList.toggle("is-bad", bad);
  };

  // iPhone and iPad expect "&" before the message text. Android expects "?".
  const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const smsLink = (text) =>
    `sms:${PHONE}${isApple ? "&" : "?"}body=${encodeURIComponent(text.replace(/\p{Surrogate}/gu, ""))}`;

  let edited = false; // the visitor changed the message by hand
  const refreshLinks = () => { $("sms").href = smsLink(draft.value); };

  const render = () => {
    const job = readJob();
    for (const name of ["beds", "baths", "half"]) {
      const more = homeForm.querySelector(`input[name="${name}"][value="more"]`);
      $(`${name}-more`).hidden = !more.checked;
    }
    const recap = buildRecap(job);
    $("recap").textContent = recap || "Your answers will show here.";
    $("edit").hidden = !recap;
    const message = buildMessage(job);
    if (!edited) draft.value = message;
    $("draft-note").hidden = !(edited && draft.value !== message);
    refreshLinks();
    refreshEmailButton();
  };

  // ---- checking answers ----
  const fieldBox = (name) => document.querySelector(`[data-field="${name}"]`);
  const setError = (name, text) => {
    const box = fieldBox(name);
    box.classList.toggle("has-error", Boolean(text));
    $(`${name}-error`).textContent = text;
    box.querySelectorAll("input,select").forEach((el) => {
      if (text) el.setAttribute("aria-invalid", "true");
      else el.removeAttribute("aria-invalid");
    });
  };
  const problemWith = (name, job) => {
    if (name === "area") return job.area.length < 2 ? ASK.area : "";
    if (job[name]) return "";
    const more = homeForm.querySelector(`input[name="${name}"][value="more"]`);
    if (more && more.checked) return "Choose how many.";
    return ASK[name] || "";
  };
  const focusField = (name) => {
    const box = fieldBox(name);
    const select = box.querySelector("div:not([hidden]) > select");
    const target = select || box.querySelector("input,select");
    target.focus({ preventScroll: true });
    box.scrollIntoView({ block: "center" });
  };
  const checkHome = () => {
    const job = readJob();
    const missing = [];
    for (const name of ["area", "service", "beds", "baths", "half", "condition"]) {
      const text = problemWith(name, job);
      setError(name, text);
      if (text) missing.push(name);
    }
    if (!missing.length) return true;
    const n = missing.length;
    setStatus($("status"), `${n === 1 ? "One answer is" : `${n} answers are`} still needed. Nothing has been sent.`, true);
    focusField(missing[0]);
    return false;
  };

  // ---- text and copy ----
  $("sms").addEventListener("click", (event) => {
    if (!checkHome()) { event.preventDefault(); return; }
    refreshLinks();
    setStatus($("status"), "Your messaging app should open with the message ready. I won’t get it until you press Send there.");
  });

  let copyTimer;
  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(draft.value);
      return true;
    } catch {
      $("draft-fold").open = true;
      draft.focus();
      draft.select();
      draft.setSelectionRange(0, draft.value.length);
      try { return document.execCommand("copy"); } catch { return false; }
    }
  };
  $("copy").addEventListener("click", async () => {
    if (!checkHome()) return;
    const ok = await copyMessage();
    clearTimeout(copyTimer);
    if (ok) {
      $("copy").textContent = "Copied";
      copyTimer = setTimeout(() => { $("copy").textContent = "Copy for Kijiji"; }, 3000);
      setStatus($("status"), "Copied, but not sent yet. Go back to our Kijiji chat, paste it and press Send.");
    } else {
      setStatus($("status"), "Your browser didn’t allow copying. The message is selected below. Press and hold it, choose Copy, then paste it into our chat.", true);
    }
  });

  // ---- hand edits to the message ----
  draft.addEventListener("input", () => {
    edited = draft.value !== buildMessage(readJob());
    setStatus($("status"), "");
    render();
  });
  $("rebuild").addEventListener("click", () => { edited = false; render(); draft.focus(); });
  $("edit").addEventListener("click", (event) => { event.preventDefault(); focusField("area"); });

  // ---- optional email reply through Formspree ----
  const TIMEOUT_MS = 15000;
  let sending = false;
  let acceptedKey = "";
  const requestKey = () => JSON.stringify([draft.value, $("name").value.trim(), $("email").value.trim()]);
  function refreshEmailButton() {
    const already = acceptedKey !== "" && acceptedKey === requestKey();
    $("email-send").disabled = sending || already;
    if (!sending) $("email-send").textContent = already ? "Request submitted" : "Send my request";
  }
  const checkEmailFields = () => {
    const name = oneLine($("name").value);
    const email = $("email");
    setError("name", name ? "" : "Add your first name.");
    setError("email", !email.value.trim() ? "Add the email address for my reply."
      : email.validity.valid && /\.[^.@\s]{2,}$/.test(email.value.trim()) ? "" : "Check this address. It should look like name@example.com.");
    const bad = ["name", "email"].find((key) => $(`${key}-error`).textContent);
    if (bad) $(bad).focus();
    return !bad;
  };

  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = $("email-status");
    if (sending || (acceptedKey && acceptedKey === requestKey())) return;
    if (!checkHome()) { setStatus(status, "Some answers about your home are missing. Nothing has been sent.", true); return; }
    if (!checkEmailFields()) { setStatus(status, ""); return; }
    if (navigator.onLine === false) {
      setStatus(status, "You’re offline, so nothing was sent. Your answers are still here. Try again when you’re connected.", true);
      return;
    }
    const data = new FormData(emailForm);
    if (data.get("_gotcha")) return;
    data.set("name", oneLine($("name").value));
    data.set("message", draft.value);
    data.set("_replyto", $("email").value.trim());

    const key = requestKey();
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
    sending = true;
    refreshEmailButton();
    $("email-send").textContent = "Sending…";
    setStatus(status, "Sending…");
    try {
      const response = await fetch(emailForm.action, {
        method: "POST", headers: { Accept: "application/json" }, body: data, signal: controller.signal,
      });
      if (response.ok) {
        acceptedKey = key;
        setStatus(status, key === requestKey()
          ? "The form service accepted your request. This isn’t a booking. If you don’t hear from me, text 289-698-9281."
          : "Your earlier version was accepted by the form service. Your latest changes haven’t been sent.");
      } else {
        setStatus(status, "The form service didn’t accept this, so it wasn’t sent. Your answers are still here. Try again, or text or copy the message instead.", true);
      }
    } catch {
      setStatus(status, timedOut
        ? "This is taking too long, and I can’t tell if it went through. Your answers are still here. Texting the message is the surest way to reach me."
        : "The connection dropped, and I can’t tell if it went through. Your answers are still here. Try again, or text the message instead.", true);
    } finally {
      clearTimeout(timer);
      sending = false;
      refreshEmailButton();
    }
  });

  // ---- keep everything in step ----
  homeForm.addEventListener("submit", (event) => event.preventDefault());
  const onHomeChange = (event) => {
    const box = event.target.closest("[data-field]");
    if (box && box.classList.contains("has-error") && !problemWith(box.dataset.field, readJob())) setError(box.dataset.field, "");
    setStatus($("status"), "");
    render();
  };
  homeForm.addEventListener("input", onHomeChange);
  homeForm.addEventListener("change", onHomeChange);
  emailForm.addEventListener("input", (event) => {
    const box = event.target.closest("[data-field]");
    if (box && box.classList.contains("has-error")) setError(box.dataset.field, "");
    if (!sending) setStatus($("email-status"), "");
    refreshEmailButton();
  });
  window.addEventListener("pageshow", render);
  $("unusual").href = smsLink("Hi Antonette, I’d like to ask about cleaning a space.\nType of space: \nSize: \nArea: ");
  render();
})();
