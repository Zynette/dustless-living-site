// Lets someone take, check and remove photos on their phone before they send them.
// Each photo is made smaller here first, which also takes out its location.
// Nothing leaves the phone until they press send.
window.quotePhotos = (root) => {
  // What each photo is for: [name, how to take it]
  const SHOWS = {
    kitchen: ["The kitchen", "The stove and the wall behind it. Add the hood if you have one."],
    bathroom: ["The bathroom", "The tub or shower, and the sink."],
    floors: ["The floors", "A corner or edge where you notice it most."],
    spots: ["The dark spots", "One close up, and one from further back."],
    blocked: ["The fullest room", "From the doorway, so we can plan how to get around."],
    petHair: ["Where the hair collects", "A rug, a sofa or a corner."],
    secondKitchen: ["The second kitchen", "The stove and the counters."],
    rooms: ["The main rooms", "From each doorway is plenty."],
    other: ["Anything you’d like us to see", "Stand back a little, so we can tell where it is."],
  };
  const EACH = 2;
  const LONGEST = 1400; // pixels
  const BIGGEST = 360000; // bytes
  const make = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  let photos = []; // { shows, url, data, sent }
  let asked = [];
  let redraws = [];
  const wanted = () => photos.filter((photo) => asked.includes(photo.shows));

  const shrink = async (file) => {
    const url = URL.createObjectURL(file);
    try {
      const picture = new Image();
      picture.src = url;
      await picture.decode();
      let scale = Math.min(1, LONGEST / Math.max(picture.naturalWidth, picture.naturalHeight));
      for (let tries = 0; tries < 6; tries += 1, scale *= 0.8) {
        const canvas = make("canvas", {
          width: Math.round(picture.naturalWidth * scale),
          height: Math.round(picture.naturalHeight * scale),
        });
        canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
        const small = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.75));
        if (small && small.size <= BIGGEST) return small;
      }
      throw new Error("Still too big");
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const toText = (blob) =>
    new Promise((done, fail) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result.split(",")[1]);
      reader.onerror = () => fail(reader.error);
      reader.readAsDataURL(blob);
    });

  const consent = make("input", { type: "checkbox", id: "photoOk" });
  const consentError = make("p", { className: "field-error" });
  consentError.setAttribute("role", "alert");
  const consentRow = make("div", { className: "detail-ok", hidden: true },
    make("label", { className: "sq-check" }, consent,
      make("span", { textContent: "Use these photos to prepare my quote and plan my visit. Only Dustless Living sees them, and they’re deleted within 30 days." })),
    consentError);
  consent.addEventListener("change", () => { consentError.textContent = ""; });
  const slots = make("div");
  root.append(slots, consentRow);

  const draw = () => {
    consentRow.hidden = !wanted().length;
    if (consentRow.hidden) consent.checked = false;
  };
  const addSlot = (shows) => {
    const [name, hint] = SHOWS[shows];
    const note = make("p", { className: "detail-note" });
    note.setAttribute("role", "status");
    const list = make("div", { className: "detail-list" });
    const buttons = make("div", { className: "detail-buttons" });
    const redraw = () => {
      const mine = photos.filter((photo) => photo.shows === shows);
      list.replaceChildren(...mine.map((photo, i) => {
        const remove = make("button", { type: "button", textContent: "Remove" });
        remove.setAttribute("aria-label", `Remove photo ${i + 1} of ${name.toLowerCase()}`);
        remove.addEventListener("click", () => {
          URL.revokeObjectURL(photo.url);
          photos = photos.filter((other) => other !== photo);
          note.textContent = "Photo removed.";
          redraw();
          (buttons.querySelector("input") || remove).focus();
        });
        return make("figure", {}, make("img", { src: photo.url, alt: `Your photo ${i + 1} of ${name.toLowerCase()}` }), ...(photo.sent ? [] : [remove]));
      }));
      buttons.hidden = mine.length >= EACH;
      draw();
    };
    const take = async (input) => {
      const files = Array.from(input.files).slice(0, EACH - photos.filter((photo) => photo.shows === shows).length);
      input.value = ""; // so the same photo can be picked again
      if (!files.length) return;
      note.textContent = "Getting it ready…";
      let failed = false;
      for (const file of files) {
        try {
          const small = await shrink(file);
          photos.push({ shows, url: URL.createObjectURL(small), data: await toText(small), sent: false });
        } catch (err) {
          console.warn("That photo could not be opened:", err);
          failed = true;
        }
      }
      note.textContent = failed ? "We couldn’t open that one. Try another, or describe it below." : "Added. It isn’t sent yet.";
      redraw();
    };
    const button = (text, camera) => {
      const input = make("input", { type: "file", accept: "image/*", multiple: !camera });
      if (camera) input.setAttribute("capture", "environment");
      input.setAttribute("aria-label", `${text}: ${name.toLowerCase()}`);
      input.addEventListener("change", () => take(input));
      return make("label", { className: "btn btn-soft detail-btn" }, input, make("span", { textContent: text }));
    };
    // A computer has no camera to open, so it only gets the second button
    if (window.matchMedia("(pointer: coarse)").matches) buttons.append(button("Take a photo", true));
    buttons.append(button("Choose a photo", false));
    const slot = make("div", { className: "detail-slot" },
      make("p", {}, make("strong", { textContent: name }), make("small", { textContent: hint })), list, buttons, note);
    slot.dataset.shows = shows;
    slots.append(slot);
    redraws.push(redraw);
    redraw();
  };

  return {
    names: (ids) => ids.map((id) => SHOWS[id][0].toLowerCase()),
    // Show a place for each photo that would help, and keep the ones already taken
    ask(ids) {
      if (ids.join() === asked.join()) return;
      asked = ids;
      slots.replaceChildren();
      redraws = [];
      ids.forEach(addSlot);
      draw();
    },
    count: () => wanted().length,
    waiting: () => wanted().filter((photo) => !photo.sent).length,
    agreed() {
      const fine = !wanted().length || consent.checked;
      consentError.textContent = fine ? "" : "Please tick this, or remove the photos.";
      if (!fine) consent.focus();
      return fine;
    },
    // who: { key } for a new request, or { token } from our own link. Returns how many didn't go.
    async send(who, progress) {
      const waiting = wanted().filter((photo) => !photo.sent);
      for (const [i, photo] of waiting.entries()) {
        progress(`Sending photo ${i + 1} of ${waiting.length}…`);
        try {
          const response = await fetch("/api/request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "photo", ...who, shows: photo.shows, consent: true, photo: photo.data }),
            signal: AbortSignal.timeout(60000),
          });
          if (!response.ok) throw new Error(`Status ${response.status}`);
          photo.sent = true;
          photo.data = "";
        } catch (err) {
          console.warn("A photo was not sent:", err);
        }
      }
      redraws.forEach((redraw) => redraw());
      return this.waiting();
    },
  };
};
