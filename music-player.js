(() => {
  "use strict";

  const backdrop = document.getElementById("music-player");
  const dialog = backdrop?.querySelector(".music-window");
  const stage = document.getElementById("music-stage");
  const embed = document.getElementById("music-embed");
  const embedWrap = document.getElementById("music-embed-wrap");
  const title = document.getElementById("music-track-title");
  const note = document.getElementById("music-track-note");
  const spotifyLink = document.getElementById("music-source-link");
  const count = document.getElementById("music-count");
  const list = document.getElementById("music-list");
  const form = document.getElementById("music-add-form");
  const formNote = document.getElementById("music-form-note");
  const search = document.getElementById("music-search");
  const shuffleButton = document.querySelector("[data-music-shuffle]");
  const repeatButton = document.querySelector("[data-music-repeat]");
  if (!backdrop || !stage || !dialog || !embed) return;

  const KEY = "portfolio-spotify-records";
  const MAX_DISCS = 10;
  const defaultRecords = [
    {
      name: "Nicole",
      kind: "album",
      url: "https://open.spotify.com/album/0TMmGHybMKtsjBBEmwXHkF",
      cover: "https://image-cdn-ak.spotifycdn.com/image/ab67616d00001e0289aa3d00d339b8948374782b",
      featured: true,
    },
    {
      name: "petal",
      kind: "album",
      url: "https://open.spotify.com/album/2k4FmEtXR0WiDW0Ac2QArT",
      cover: "https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e028baf677ee2d8dda6cc9fcbd7",
      featured: true,
    },
  ];
  const palettes = [
    ["#193e4b", "#a5d3cb", "#e7bf73"], ["#573a5e", "#f0d7a3", "#d97873"],
    ["#d9b866", "#314d43", "#f3e8d0"], ["#273854", "#f2a77b", "#f4e9d3"],
    ["#8a5145", "#f1d6b8", "#302a36"], ["#43645d", "#e6d3af", "#da7658"],
  ];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let customRecords = loadRecords();
  let records = [...defaultRecords, ...customRecords];
  let active = 0;
  let shuffle = false;
  let repeat = true;
  const shufflePlayed = new Set();
  const shuffleHistory = [];
  let closeTimer = 0;
  let position = 0;
  let velocity = 0;
  let swing = 0;
  let swingVelocity = 0;
  let lastFrame = 0;
  let target = 0;
  let raf = 0;
  let pointer = null;
  let dragged = false;
  const motion = { spacing: 1.02, rise: 0.24, depth: 0.42, yaw: 22, fan: -10, tilt: -6, roll: 110, bounce: 0.22, duration: 0.9, loop: true };
  let returnFocus = null;
  let wheel = 0;
  let wheelAt = 0;
  let stepAt = 0;

  function loadRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter((record) => record && typeof record.name === "string" && validSpotifyUrl(record.url) && !isDefaultRecord(record)).slice(0, Math.max(0, MAX_DISCS - defaultRecords.length)) : [];
    } catch { return []; }
  }

  function spotifyIdentity(value) {
    try {
      const url = new URL(value);
      const match = url.pathname.match(/(?:^|\/)(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
      return match ? `${match[1]}/${match[2]}` : "";
    } catch { return ""; }
  }

  function isDefaultRecord(record) {
    const identity = spotifyIdentity(record?.url);
    return Boolean(identity && defaultRecords.some((item) => spotifyIdentity(item.url) === identity));
  }

  function validSpotifyUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && url.hostname === "open.spotify.com" && /^(?:\/intl-[a-z-]+)?\/(track|album|playlist|artist|episode|show)\/[A-Za-z0-9]+/.test(url.pathname);
    } catch { return false; }
  }

  function validSpotifyCover(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && (url.hostname === "i.scdn.co" || url.hostname.endsWith(".spotifycdn.com"));
    } catch { return false; }
  }

  function attachDiscCover(art, record) {
    if (!record.cover || !validSpotifyCover(record.cover) || art.querySelector(".music-disc-cover")) return;
    art.dataset.spotifyCover = "";
    const cover = document.createElement("img");
    cover.className = "music-disc-cover";
    cover.alt = "";
    cover.draggable = false;
    cover.loading = "lazy";
    cover.src = record.cover;
    cover.addEventListener("error", () => cover.remove(), { once: true });
    art.prepend(cover);
  }

  async function loadSpotifyCover(record) {
    if (validSpotifyCover(record.cover)) return;
    try {
      const endpoint = `https://open.spotify.com/oembed?url=${encodeURIComponent(record.url)}`;
      const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const metadata = await response.json();
      if (!validSpotifyCover(metadata.thumbnail_url)) return;
      record.cover = metadata.thumbnail_url;
      save();
      const index = records.findIndex((item) => item.url === record.url);
      const art = stage.querySelector(`.music-disc-card[data-index="${index}"] .music-disc-art`);
      if (art) attachDiscCover(art, record);
    } catch {
      // Keep the generated disc label if Spotify metadata is unavailable.
    }
  }

  function embedUrl(value) {
    const url = new URL(value);
    const match = url.pathname.match(/(?:^|\/)(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]+)/);
    return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=${document.body.classList.contains("dark-mode") ? "0" : "1"}`;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(customRecords)); }
    catch { formNote.textContent = "Could not save in this browser. The player still works this session."; }
  }

  function wrap(index) {
    if (!records.length) return 0;
    return (index % records.length + records.length) % records.length;
  }

  function offsetOf(index, value) {
    return index - value;
  }

  function stepSpring(x, v, to, omega, damping, dt) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      v += (-omega * omega * (x - to) - 2 * damping * omega * v) * h;
      x += v * h;
    }
    return [x, v];
  }

  function releaseTarget(value, speed) {
    const here = Math.round(value);
    let next = Math.round(value + speed * 0.2);
    next = Math.min(Math.max(next, here - 3), here + 3);
    return next;
  }

  function setSelected(index, play) {
    if (!records.length) return;
    active = wrap(index);
    target = active;
    velocity = 0;
    updateSelection();
    wake();
  }

  function updateSelection(loadSource = true) {
    if (!records.length) return;
    const record = records[active];
    title.textContent = record.name;
    note.textContent = `${record.kind === "playlist" ? "Spotify playlist" : record.kind === "album" ? "Spotify album" : "Spotify track"} · Select another disc to switch.`;
    spotifyLink.hidden = false;
    spotifyLink.href = record.url;
    count.textContent = `${String(active + 1).padStart(2, "0")} / ${String(records.length).padStart(2, "0")}`;
    if (loadSource) {
      embed.title = `Spotify player: ${record.name}`;
      embed.src = embedUrl(record.url);
      embedWrap.dataset.kind = record.kind;
      embedWrap.hidden = false;
    }
    renderList();
    stage.querySelectorAll(".music-disc-card").forEach((card, index) => card.setAttribute("aria-current", String(index === active)));
  }

  function renderList() {
    list.replaceChildren();
    const query = search?.value.trim().toLocaleLowerCase() || "";
    const visibleRecords = records.map((record, index) => ({ record, index }))
      .filter(({ record }) => !query || record.name.toLocaleLowerCase().includes(query));
    visibleRecords.forEach(({ record, index }) => {
      const row = document.createElement("li");
      const select = document.createElement("button");
      select.type = "button";
      select.textContent = record.name;
      select.setAttribute("aria-current", String(index === active));
      select.addEventListener("click", () => setSelected(index, true));
      row.append(select);
      if (!isDefaultRecord(record)) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "music-remove";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove ${record.name}`);
        remove.addEventListener("click", () => {
          const customIndex = customRecords.findIndex((item) => spotifyIdentity(item.url) === spotifyIdentity(record.url));
          if (customIndex >= 0) customRecords.splice(customIndex, 1);
          records = [...defaultRecords, ...customRecords];
          save();
          formNote.textContent = `${records.length}/10 discs filled. Saved in this browser.`;
          active = Math.min(active, records.length - 1);
          renderDiscs();
          setSelected(active, true);
        });
        row.append(remove);
      }
      list.append(row);
    });
    if (!visibleRecords.length) {
      const empty = document.createElement("li");
      empty.className = "music-list-empty";
      empty.textContent = query ? "No matching records." : "Your collection is empty.";
      list.append(empty);
    }
  }

  function renderDiscs() {
    stage.replaceChildren();
    const items = [...records, ...Array.from({ length: Math.max(0, MAX_DISCS - records.length) }, () => ({ name: "", kind: "empty" }))];
    items.forEach((record, index) => {
      const button = document.createElement("button");
      const tilt = document.createElement("span");
      const roll = document.createElement("span");
      const art = document.createElement("span");
      const label = document.createElement("span");
      const strong = document.createElement("strong");
      const small = document.createElement("small");
      const hub = document.createElement("span");
      const sheen = document.createElement("span");
      button.type = "button";
      button.className = "music-disc-card";
      tilt.className = "music-disc-tilt";
      roll.className = "music-disc-roll";
      if (record.name) button.setAttribute("aria-label", `Select ${record.name}`);
      else {
        button.dataset.emptySlot = "";
        button.setAttribute("aria-label", `Empty disc slot ${index + 1}. Add a Spotify link to fill it.`);
      }
      button.addEventListener("click", () => {
        if (dragged) { dragged = false; return; }
        if (record.name) setSelected(index, true);
        else document.getElementById("music-track-url")?.focus();
      });
      art.className = "music-disc-art";
      label.className = "music-disc-label";
      strong.textContent = record?.name || "";
      small.textContent = record.kind === "playlist" ? "SIDE A · PLAYLIST" : "SIDE A · SPOTIFY";
      hub.className = "music-disc-hub";
      sheen.className = "music-disc-sheen";
      if (record.name) {
        label.append(strong, small);
        if (record.cover) attachDiscCover(art, record);
      }
      art.append(label, hub, sheen);
      roll.append(art);
      tilt.append(roll);
      button.append(tilt);
      button.dataset.index = String(index);
      button.style.setProperty("--disc-bg", palettes[index % palettes.length][0]);
      button.style.setProperty("--disc-ink", palettes[index % palettes.length][1]);
      button.style.setProperty("--disc-label", palettes[index % palettes.length][2]);
      stage.append(button);
    });
    delete stage.dataset.empty;
    paint();
  }

  function paint() {
    const cards = [...stage.querySelectorAll(".music-disc-card")];
    cards.forEach((card, index) => {
      const dx = offsetOf(index, position);
      const d = offsetOf(index, swing);
      const near = Math.min(d, 2.2);
      const x = dx * motion.spacing;
      const y = -dx * motion.rise;
      const z = near * motion.depth;
      const yaw = motion.yaw + d * motion.fan;
      const roll = d * motion.roll;
      const opacity = d < -2.5 ? Math.max(0, 1 - (-d - 2.5) / 1.2) : 1;
      const size = cards[index].offsetWidth || 230;
      const cx = Number(stage.dataset.pointerX || 0);
      const cy = Number(stage.dataset.pointerY || 0);
      card.style.transform = `translate(-50%,-50%) translate3d(${(x * size).toFixed(2)}px,${(y * size).toFixed(2)}px,${(z * size).toFixed(2)}px) rotateZ(${motion.tilt}deg) rotateY(${yaw.toFixed(3)}deg) rotateX(8deg)`;
      card.style.zIndex = String(100 + Math.round(d * 10));
      card.style.opacity = opacity < 1 ? opacity.toFixed(3) : "";
      card.style.visibility = dx < -4 || dx > 2.8 || opacity <= 0 ? "hidden" : "";
      card.setAttribute("aria-current", String(index === active));
      card.toggleAttribute("data-centered", Math.abs(dx) < 0.015);
      card.style.setProperty("--disc-px", String(cx));
      card.style.setProperty("--disc-py", String(cy));
      card.style.setProperty("--disc-glint", `${(yaw * 3 + x * 40).toFixed(1)}deg`);
      const rollLayer = card.querySelector(".music-disc-roll");
      if (rollLayer) rollLayer.style.setProperty("--disc-roll", `${roll.toFixed(2)}deg`);
      const art = card.querySelector(".music-disc-art");
      if (art) {
        art.style.filter = art.hasAttribute("data-spotify-cover") ? "" : index === active ? "brightness(1.05)" : "brightness(.92)";
      }
    });
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min((now - (lastFrame || now)) / 1000, 1 / 20);
    lastFrame = now;
    const omega = (2 * Math.PI) / Math.max(motion.duration, 0.1);
    const slideDamping = 1 - motion.bounce / 2;
    const tiltDamping = 1 - motion.bounce;
    if (!pointer) [position, velocity] = stepSpring(position, velocity, target, omega, slideDamping, dt);
    [swing, swingVelocity] = stepSpring(swing, swingVelocity, position, omega * 1.05, tiltDamping, dt);
    paint();
    const settled = !pointer && Math.abs(position - target) < 1e-3 && Math.abs(velocity) < 1e-2 && Math.abs(swing - position) < 1e-3 && Math.abs(swingVelocity) < 1e-2;
    if (settled) {
      position = swing = target;
      velocity = swingVelocity = 0;
      lastFrame = 0;
      paint();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (reducedMotion && !pointer) { position = swing = target; velocity = swingVelocity = 0; paint(); return; }
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function step(delta) {
    if (!records.length) return;
    if (shuffle && delta < 0 && shuffleHistory.length) {
      const previous = shuffleHistory.pop();
      const index = records.findIndex((record) => spotifyIdentity(record.url) === previous);
      if (index >= 0) setSelected(index, true);
      return;
    }
    if (shuffle && delta > 0 && records.length > 1) {
      shufflePlayed.add(spotifyIdentity(records[active].url));
      let candidates = records.map((record, index) => ({ record, index }))
        .filter(({ record }) => !shufflePlayed.has(spotifyIdentity(record.url)));
      if (!candidates.length && repeat) {
        shufflePlayed.clear();
        shufflePlayed.add(spotifyIdentity(records[active].url));
        candidates = records.map((record, index) => ({ record, index }))
          .filter(({ record }) => !shufflePlayed.has(spotifyIdentity(record.url)));
      }
      if (!candidates.length) return;
      shuffleHistory.push(spotifyIdentity(records[active].url));
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      setSelected(next.index, true);
      return;
    }
    const next = active + delta;
    if (!repeat && (next < 0 || next >= records.length)) return;
    setSelected(wrap(next), true);
  }

  function clearPlayer() {
    active = 0;
    position = target = velocity = 0;
    embed.removeAttribute("src");
    spotifyLink.hidden = true;
    embedWrap.hidden = true;
    title.textContent = "Your collection";
    note.textContent = "Add Spotify tracks, albums, or playlists to start listening.";
    count.textContent = "00 / 00";
    renderList();
    renderDiscs();
  }

  function openPlayer(event) {
    window.clearTimeout(closeTimer);
    backdrop.classList.remove("is-closing");
    returnFocus = event.currentTarget;
    backdrop.hidden = false;
    document.body.classList.add("music-player-open");
    backdrop.classList.remove("is-opening");
    void backdrop.offsetWidth;
    backdrop.classList.add("is-opening");
    dialog.querySelector("[data-music-close]")?.focus({ preventScroll: true });
    if (!records.length) document.getElementById("music-track-name")?.focus({ preventScroll: true });
    else if (!embed.hasAttribute("src")) setSelected(active, true);
  }

  function closePlayer() {
    if (backdrop.hidden || backdrop.classList.contains("is-closing")) return;
    backdrop.classList.remove("is-opening");
    backdrop.classList.add("is-closing");
    // Keep the selected player mounted while the pop out is closed so playback
    // can continue as the visitor browses the portfolio.
    closeTimer = window.setTimeout(() => {
      backdrop.hidden = true;
      backdrop.classList.remove("is-closing");
      document.body.classList.remove("music-player-open");
      returnFocus?.focus();
    }, reducedMotion ? 0 : 190);
  }

  document.querySelectorAll("[data-music-open]").forEach((button) => button.addEventListener("click", openPlayer));
  document.querySelectorAll("[data-music-close]").forEach((button) => button.addEventListener("click", closePlayer));
  backdrop.addEventListener("click", (event) => { if (event.target === backdrop) closePlayer(); });
  document.addEventListener("keydown", (event) => {
    if (backdrop.hidden) return;
    if (event.key === "Escape") { closePlayer(); return; }
    if (event.key === "Tab") {
      const focusable = [...dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),iframe,[tabindex]:not([tabindex="-1"])')].filter((el) => el.getClientRects().length);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    }
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") { event.preventDefault(); step(-1); }
    if (event.key === "ArrowRight" || event.key === "ArrowDown") { event.preventDefault(); step(1); }
    if (event.key === "Home") { event.preventDefault(); setSelected(0); }
    if (event.key === "End") { event.preventDefault(); setSelected(records.length - 1); }
  });
  document.querySelectorAll("[data-music-prev]").forEach((button) => button.addEventListener("click", () => step(-1)));
  document.querySelectorAll("[data-music-next]").forEach((button) => button.addEventListener("click", () => step(1)));
  shuffleButton?.addEventListener("click", () => {
    shuffle = !shuffle;
    shufflePlayed.clear();
    shuffleHistory.length = 0;
    if (shuffle) shufflePlayed.add(spotifyIdentity(records[active]?.url));
    shuffleButton.setAttribute("aria-pressed", String(shuffle));
  });
  repeatButton?.addEventListener("click", () => {
    repeat = !repeat;
    repeatButton.setAttribute("aria-pressed", String(repeat));
    repeatButton.textContent = `Repeat: ${repeat ? "all" : "off"}`;
  });
  search?.addEventListener("input", renderList);
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const url = String(data.get("url") || "").trim();
    if (!validSpotifyUrl(url)) {
      formNote.textContent = "Paste a Spotify track, album, playlist, artist, episode, or show link.";
      return;
    }
    if (!name) return;
    const kind = url.match(/(?:^|\/)(track|album|playlist|artist|episode|show)\//)?.[1] || "track";
    const record = { name, url, kind };
    if (isDefaultRecord(record)) {
      formNote.textContent = "That album is already in the featured collection.";
      return;
    }
    const existing = customRecords.findIndex((item) => spotifyIdentity(item.url) === spotifyIdentity(url));
    if (existing >= 0) customRecords[existing] = record;
    else if (customRecords.length < MAX_DISCS - defaultRecords.length) customRecords.push(record);
    else { formNote.textContent = "The collection is full (10 discs). Remove one to add another."; return; }
    records = [...defaultRecords, ...customRecords];
    save();
    form.reset();
    formNote.textContent = `${records.length}/10 discs filled. Press Play in Spotify to listen.`;
    renderDiscs();
    setSelected(records.indexOf(record), true);
    void loadSpotifyCover(record);
  });

  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    pointer = { id: event.pointerId, x0: event.clientX, pos0: position, moved: false, samples: [{ t: event.timeStamp, x: event.clientX }] };
    dragged = false;
  });
  stage.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse") {
      const rect = stage.getBoundingClientRect();
      stage.dataset.pointerX = String(Math.max(-1, Math.min(1, (event.clientX - (rect.left + rect.width / 2)) / rect.width)));
      stage.dataset.pointerY = String(Math.max(-1, Math.min(1, (event.clientY - (rect.top + rect.height / 2)) / rect.height)));
      paint();
    }
    if (!pointer || pointer.id !== event.pointerId || !records.length) return;
    const dx = event.clientX - pointer.x0;
    if (!pointer.moved) {
      if (Math.abs(dx) < 6) return;
      pointer.moved = true;
      pointer.x0 = event.clientX;
      pointer.pos0 = position;
      velocity = 0;
      stage.setPointerCapture(event.pointerId);
      dragged = true;
      stage.dataset.dragging = "";
    }
    const discSize = stage.querySelector(".music-disc-card")?.offsetWidth || 230;
    const raw = pointer.pos0 - (event.clientX - pointer.x0) / (discSize * motion.spacing);
    position = Math.max(0, Math.min(records.length - 1, raw));
    pointer.samples.push({ t: event.timeStamp, x: event.clientX });
    if (pointer.samples.length > 6) pointer.samples.shift();
    const nextActive = Math.max(0, Math.min(records.length - 1, Math.round(position)));
    if (nextActive !== active) {
      active = nextActive;
      updateSelection(false);
    }
    wake();
  });
  const endDrag = (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const drag = pointer;
    pointer = null;
    if (drag.moved && records.length) {
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const ms = Math.max(last.t - first.t, 1);
      velocity = event.type === "pointercancel" ? 0 : (-(last.x - first.x) / ms / ((stage.querySelector(".music-disc-card")?.offsetWidth || 230) * motion.spacing)) * 1000;
      target = Math.max(0, Math.min(records.length - 1, releaseTarget(position, velocity)));
      active = Math.max(0, Math.min(records.length - 1, Math.round(target)));
      updateSelection(true);
      wake();
    }
    delete stage.dataset.dragging;
    if (drag.moved) window.setTimeout(() => { dragged = false; }, 0);
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("pointerleave", () => {
    stage.dataset.pointerX = "0";
    stage.dataset.pointerY = "0";
    paint();
  });
  stage.addEventListener("wheel", (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = performance.now();
    if (now - wheelAt > 160) wheel = 0;
    wheelAt = now;
    wheel += event.deltaX;
    if (Math.abs(wheel) > 50 && now - stepAt > 320) {
      step(Math.sign(wheel));
      wheel = 0;
      stepAt = now;
    }
  }, { passive: false });

  renderDiscs();
  formNote.textContent = `${records.length}/10 discs filled. Saved in this browser.`;
  if (records.length) {
    title.textContent = records[0].name;
    note.textContent = "Shared featured album · Select a disc to open it in Spotify.";
    count.textContent = `01 / ${String(records.length).padStart(2, "0")}`;
    renderList();
  }
  records.forEach((record) => { void loadSpotifyCover(record); });
})();
