// Lets someone add the photos or answers we asked them for, all in one go.
// The code after # picks the request. Browsers never send that part to the website's server logs.
// Opening the page changes nothing. Only the send button does.
(() => {
  const $ = (id) => document.getElementById(id);
  const token = window.location.hash.slice(1);
  const photos = window.quotePhotos($("detailsPhotos"));
  const ask = async (message) => {
    const response = await fetch("/api/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, ...message }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw Object.assign(new Error(`Status ${response.status}`), { status: response.status });
    return (await response.json()).details;
  };
  const show = (details) => {
    const open = details.state === "open";
    $("detailsForm").hidden = !open;
    $("detailsStatus").textContent = {
      open: `Request ${details.reference}`,
      done: `Thank you. We have everything we asked for on request ${details.reference}, and we’ll send your written quote next.`,
    }[details.state] || "This link is closed. Text us and we’ll help you from there.";
    $("detailsAsk").replaceChildren(
      ...details.words.map((text) => Object.assign(document.createElement("li"), { textContent: text }))
    );
    if (open) photos.ask(details.photos);
    $("detailsWordsLabel").textContent = details.words.length ? "Your answer" : "Rather describe it?";
  };
  const problem = (err) => {
    console.warn("The request could not load:", err);
    $("detailsStatus").textContent = err.status === 400 || err.status === 404
      ? "We can’t find that request. Please use the link in our latest message, or text us."
      : "We can’t load this right now. Please try again in a few minutes, or text us.";
  };
  let busy = false;
  $("detailsForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const words = $("detailsWords").value.trim();
    if (busy) return;
    if (!words && !photos.count()) {
      $("detailsError").textContent = "Add a photo or a few words first.";
      $("detailsWords").focus();
      return;
    }
    if (!photos.agreed()) return;
    busy = true;
    const button = $("detailsSend");
    button.disabled = true;
    button.textContent = "Sending…";
    $("detailsError").textContent = "";
    try {
      const left = await photos.send({ token }, (text) => { button.textContent = text; });
      if (left) throw new Error(`${left} photos didn't go`);
      show(await ask({ action: "addDetails", words }));
      $("detailsTitle").focus();
    } catch (err) {
      console.warn("The details were not sent:", err);
      $("detailsError").textContent = "We couldn’t confirm that everything was sent. It’s still here, so please try again, or text it to 289-698-9281.";
    }
    busy = false;
    button.disabled = false;
    button.textContent = "Send";
  });
  ask({ action: "details" }).then(show, problem);
  // A different link opened in the same tab only changes the part after the #
  window.addEventListener("hashchange", () => window.location.reload());
})();
