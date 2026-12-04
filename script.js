(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------------------
     1. Year & Theme Toggle
     --------------------------------------------------------- */
  const yearEl = document.getElementById("current-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const toggleButton = document.getElementById("toggle-button");
  const themeLabel = document.getElementById("theme-label");
  const savedTheme = localStorage.getItem("portfolio-theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

  let committedThemeIsDark = savedTheme ? savedTheme === "dark" : prefersDark;

  function applyTheme(isDark) {
    document.body.classList.toggle("dark-mode", isDark);
    if (toggleButton) toggleButton.setAttribute("aria-pressed", String(isDark));
    if (themeLabel) themeLabel.textContent = isDark ? "Light" : "Dark";
  }

  applyTheme(committedThemeIsDark);

  document.addEventListener("lanyard-theme-preview", (event) => {
    const preview = event.detail;
    applyTheme(preview === null ? committedThemeIsDark : Boolean(preview));
  });

  document.addEventListener("lanyard-theme-commit", (event) => {
    committedThemeIsDark = Boolean(event.detail);
    applyTheme(committedThemeIsDark);
    localStorage.setItem("portfolio-theme", committedThemeIsDark ? "dark" : "light");
  });

  toggleButton?.addEventListener("click", () => {
    const nextDark = !committedThemeIsDark;
    committedThemeIsDark = nextDark;
    applyTheme(nextDark);
    localStorage.setItem("portfolio-theme", nextDark ? "dark" : "light");
  });

  /* ---------------------------------------------------------
     Halftone wordmark footer
     --------------------------------------------------------- */
  const footer = document.getElementById("site-footer");
  const footerCanvas = footer?.querySelector(".hwf-canvas");
  const footerYear = document.getElementById("footer-year");
  if (footerYear) footerYear.textContent = String(new Date().getFullYear());

  if (footer && footerCanvas) {
    const ctx = footerCanvas.getContext("2d");
    if (ctx) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      function readFooterColor(property) {
        const value = getComputedStyle(footer).getPropertyValue(property).trim();
        const hex = value.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
        if (hex) {
          const expanded = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
          return [0, 2, 4].map((index) => parseInt(expanded.slice(index, index + 2), 16));
        }
        const rgb = value.match(/\d+(?:\.\d+)?/g);
        return rgb ? rgb.slice(0, 3).map(Number) : [0, 0, 0];
      }
      const gap = 6;
      let width = 1;
      let height = 1;
      let dpr = 1;
      let dots = [];
      let pointer = { x: -1e5, y: -1e5 };
      let ring = { x: 0, y: 0, time: -1e5 };
      let raf = 0;
      let visible = true;

      function layoutFooter() {
        const bounds = footer.getBoundingClientRect();
        width = Math.max(1, Math.round(bounds.width));
        height = Math.max(1, Math.round(bounds.height));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        footerCanvas.width = Math.round(width * dpr);
        footerCanvas.height = Math.round(height * dpr);

        const mask = document.createElement("canvas");
        mask.width = width;
        mask.height = height;
        const maskCtx = mask.getContext("2d", { willReadFrequently: true });
        if (!maskCtx) return;
        const font = '800 100px "Inter", "Helvetica Neue", Arial, sans-serif';
        maskCtx.font = font;
        const word = "cian";
        const measured = maskCtx.measureText(word).width;
        const size = measured ? (width * 1.02 / measured) * 100 : 100;
        maskCtx.font = `800 ${size}px "Inter", "Helvetica Neue", Arial, sans-serif`;
        const metrics = maskCtx.measureText(word);
        const cap = metrics.actualBoundingBoxAscent || size * 0.72;
        maskCtx.fillStyle = "#000";
        maskCtx.textBaseline = "alphabetic";
        maskCtx.fillText(word, (width - metrics.width) / 2, height + cap * 0.2);
        const pixels = maskCtx.getImageData(0, 0, width, height).data;
        dots = [];
        for (let y = 0; y < height; y += gap) {
          for (let x = 0; x < width; x += gap) {
            let coverage = 0;
            for (let sy = 0; sy < 3; sy++) {
              for (let sx = 0; sx < 3; sx++) {
                const px = Math.min(width - 1, Math.floor(x + ((sx + 0.5) * gap) / 3));
                const py = Math.min(height - 1, Math.floor(y + ((sy + 0.5) * gap) / 3));
                coverage += pixels[(py * width + px) * 4 + 3];
              }
            }
            coverage /= 9 * 255;
            if (coverage < 0.06) continue;
            const hx = x + gap / 2;
            const hy = y + gap / 2;
            dots.push({ x: hx, y: hy, vx: 0, vy: 0, hx, hy, r: Math.sqrt(coverage) * gap * 0.56 });
          }
        }
        drawFooter(performance.now());
      }

      function drawFooter(now) {
        raf = 0;
        if (!visible) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const ink = readFooterColor("--hwf-ink");
        const warm = readFooterColor("--hwf-warm");
        ctx.fillStyle = getComputedStyle(footer).getPropertyValue("--hwf-bg").trim();
        ctx.fillRect(0, 0, width, height);
        let moving = false;
        const ringAge = now - ring.time;
        const ringRadius = ringAge * 0.9;
        const pushRadius = reduced ? 0 : 80;

        for (const dot of dots) {
          if (!reduced) {
            const dx = dot.x - pointer.x;
            const dy = dot.y - pointer.y;
            const distance2 = dx * dx + dy * dy;
            if (pushRadius > 0 && distance2 < pushRadius * pushRadius) {
              const distance = Math.sqrt(distance2) + 0.001;
              const force = (1 - distance / pushRadius) * 2.6;
              dot.vx += (dx / distance) * force;
              dot.vy += (dy / distance) * force;
            }
            if (ringAge >= 0 && ringAge < 900) {
              const dxRing = dot.hx - ring.x;
              const dyRing = dot.hy - ring.y;
              const distance = Math.hypot(dxRing, dyRing) + 0.001;
              const band = 1 - Math.min(1, Math.abs(distance - ringRadius) / 26);
              if (band > 0) {
                const force = band * 3.2 * (1 - ringAge / 900);
                dot.vx += (dxRing / distance) * force;
                dot.vy += (dyRing / distance) * force;
              }
            }
            dot.vx = (dot.vx + (dot.hx - dot.x) * 0.05) * 0.84;
            dot.vy = (dot.vy + (dot.hy - dot.y) * 0.05) * 0.84;
            dot.x += dot.vx;
            dot.y += dot.vy;
            if (Math.abs(dot.vx) + Math.abs(dot.vy) > 0.02 || Math.abs(dot.x - dot.hx) + Math.abs(dot.y - dot.hy) > 0.05) {
              moving = true;
            } else {
              dot.x = dot.hx;
              dot.y = dot.hy;
              dot.vx = 0;
              dot.vy = 0;
            }
          }
          const warmth = Math.min(1, Math.hypot(dot.x - dot.hx, dot.y - dot.hy) / 28);
          const color = warmth > 0.02
            ? ink.map((channel, i) => Math.round(channel + (warm[i] - channel) * warmth))
            : ink;
          ctx.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
          ctx.beginPath();
          ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
          ctx.fill();
        }

        const needsMoreFrames = !reduced && (moving || ringAge >= 0 && ringAge < 900 || pointer.x > -1e4);
        if (needsMoreFrames) raf = requestAnimationFrame(drawFooter);
      }

      function wakeFooter() {
        if (visible && !raf) raf = requestAnimationFrame(drawFooter);
      }

      footer.addEventListener("pointermove", (event) => {
        const bounds = footerCanvas.getBoundingClientRect();
        pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
        wakeFooter();
      });
      footer.addEventListener("pointerleave", () => {
        pointer = { x: -1e5, y: -1e5 };
        wakeFooter();
      });
      footer.addEventListener("pointerdown", (event) => {
        if (reduced || event.target.closest("a, button")) return;
        const bounds = footerCanvas.getBoundingClientRect();
        ring = { x: event.clientX - bounds.left, y: event.clientY - bounds.top, time: performance.now() };
        wakeFooter();
      });
      footer.querySelector(".hwf-up")?.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      });
      const footerResizeObserver = new ResizeObserver(layoutFooter);
      footerResizeObserver.observe(footer);
      const themeObserver = new MutationObserver(wakeFooter);
      themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      const footerVisibilityObserver = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) wakeFooter();
        else if (raf) { cancelAnimationFrame(raf); raf = 0; }
      });
      footerVisibilityObserver.observe(footer);
      layoutFooter();
    }
  }

  /* ---------------------------------------------------------
     2. Header Scroll Border, Nav Spy & Mobile Menu
     --------------------------------------------------------- */
  const header = document.getElementById("site-header");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const sections = navLinks
    .map((link) => document.getElementById(link.dataset.section || ""))
    .filter(Boolean);

  function handleScroll() {
    const y = window.scrollY;
    header?.classList.toggle("scrolled", y > 12);

    let activeId = "";
    const triggerY = y + window.innerHeight * 0.35;
    for (const section of sections) {
      if (section.offsetTop <= triggerY) activeId = section.id;
    }
    navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.section === activeId);
    });
  }

  window.addEventListener("scroll", handleScroll, { passive: true });
  handleScroll();

  const menuToggle = document.getElementById("menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");

  function setMenuOpen(open) {
    if (!mobileMenu || !menuToggle) return;
    mobileMenu.hidden = !open;
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.textContent = open ? "Close" : "Menu";
  }

  menuToggle?.addEventListener("click", () => {
    setMenuOpen(Boolean(mobileMenu?.hidden));
  });

  document.querySelectorAll(".mobile-link").forEach((link) => {
    link.addEventListener("click", () => setMenuOpen(false));
  });

  /* ---------------------------------------------------------
     3. Reveal on Scroll
     --------------------------------------------------------- */
  const revealItems = document.querySelectorAll(".reveal-fade");
  if (reducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach((el) => el.classList.add("is-visible"));
  } else {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.12 }
    );
    revealItems.forEach((el) => observer.observe(el));
  }

  /* ---------------------------------------------------------
     5. Static project folders and detail drawer
     --------------------------------------------------------- */
  const folderGrid = document.getElementById("glass-folder-grid");
  const modal = document.getElementById("project-modal");
  const modalBackdrop = document.getElementById("modal-backdrop");
  const modalClose = document.getElementById("modal-close");
  const modalCategory = document.getElementById("modal-category");
  const modalTitle = document.getElementById("modal-title");
  const modalSummary = document.getElementById("modal-summary");
  const modalList = document.getElementById("modal-list");
  const modalStack = document.getElementById("modal-stack");
  const modalPreviewWrap = document.getElementById("modal-preview-wrap");
  const modalImage = document.getElementById("modal-image");
  const folderDesk = document.getElementById("folder-desk");
  const projectGallery = document.getElementById("project-gallery");
  const viewTabs = Array.from(document.querySelectorAll(".view-tab"));
  let lastTrigger = null;

  const projectsCatalog = {
    lupon: {
      title: "Lupon Cooperative Survey Management System",
      category: "Web App · Data Management",
      image: "assets/project1.jpg",
      summary:
        "A management system for Lupon Cooperative Survey, designed to streamline survey processes and enhance data collection efficiency.",
      details: [
        "Streamlined cooperative survey recording and member data organization.",
        "Structured workflow built for fast data entry and clean reporting.",
      ],
      stack: "Web App · Data Management · Front-End",
    },
    cinephile: {
      title: "Cinephile - Cinema Booking System",
      category: "UI/UX Design · Booking System",
      image: "assets/project2.png",
      summary:
        "A high-fidelity cinema booking system that allows users to browse movies, select seats, and make reservations online with ease.",
      details: [
        "Interactive movie browsing and seat-selection interface.",
        "Designed for clarity across showtime picking and reservation flow.",
      ],
      stack: "UI/UX Design · Booking System · Interactive Prototype",
    },
    farewell: {
      title: "Farewell, G2 Pubmat",
      category: "Graphic Design · Publication",
      image: "assets/project3.png",
      summary:
        "A pubmat designed for the farewell event of G2, crafted to capture cherished memories and celebrate the group's collective milestones.",
      details: [
        "Visual layout and typography composed for social publication.",
        "Balanced color hierarchy and commemorative framing.",
      ],
      stack: "Graphic Design · Publication · Visual Layout",
    },
  };

  const foldersState = [
    {
      id: "web-systems",
      label: "Web & Systems",
      tone: "light",
      files: [
        { name: "Lupon Survey System", meta: "Web App", src: "assets/project1.jpg", projectKey: "lupon" },
        { name: "Cinephile Booking", meta: "UI/UX", src: "assets/project2.png", projectKey: "cinephile" },
        { name: "Coursework Notes", meta: "BSIT 3H-G1", art: "dusk" },
      ],
      isOpen: false,
    },
    {
      id: "archives",
      label: "Archives",
      tone: "light",
      files: [
        { name: "Lupon Cooperative", meta: "System", src: "assets/project1.jpg", projectKey: "lupon" },
        { name: "Cinephile Prototype", meta: "Booking UI", src: "assets/project2.png", projectKey: "cinephile" },
        { name: "Farewell, G2 Pubmat", meta: "Publication", src: "assets/project3.png", projectKey: "farewell" },
        { name: "BulSU Portfolio Spec", meta: "CC107 · HTML/JS" },
      ],
      isOpen: false,
    },
    {
      id: "design-ui",
      label: "Design & UI",
      meta: "BulSU · 3H-G1",
      tone: "dark",
      files: [
        { name: "Farewell, G2 Pubmat", meta: "Graphic Design", src: "assets/project3.png", projectKey: "farewell" },
        { name: "Cinephile Seats UI", meta: "High-Fidelity", src: "assets/project2.png", projectKey: "cinephile" },
        { name: "UI Style Guide", meta: "CSS3 · Tokens", art: "aurora" },
      ],
      isOpen: false,
    },
  ];

  window.portfolioFolderData = foldersState;

  /* Projects View Switcher (Sphere Gallery / Folders) */
  let sphereApi = null;

  viewTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const mode = tab.dataset.projectsView;
      viewTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", String(active));
      });
      if (folderDesk) {
        folderDesk.hidden = mode !== "folders";
        if (mode === "folders") {
          folderDesk.classList.add("is-visible");
          window.refreshPromptFolders?.();
        }
      }
      if (projectGallery) {
        projectGallery.hidden = mode !== "gallery";
        if (mode === "gallery") {
          projectGallery.classList.add("is-visible");
          sphereApi?.refreshLayout();
        }
      }
      sphereApi?.setVisible(mode === "gallery");
    });
  });

  /* ---------------------------------------------------------
     5b. 3D Curved Spherical Dome Gallery
     --------------------------------------------------------- */
  function initSphereGallery() {
    const stage = document.getElementById("sphere-stage");
    const cloud = document.getElementById("sphere-cloud");
    const prevBtn = document.getElementById("sphere-prev");
    const nextBtn = document.getElementById("sphere-next");
    const autoBtn = document.getElementById("sphere-auto-btn");
    const inspectBtn = document.getElementById("sphere-inspect-btn");
    const activeTagEl = document.getElementById("sphere-active-tag");
    const activeCounterEl = document.getElementById("sphere-active-counter");
    const activeTitleEl = document.getElementById("sphere-active-title");

    if (!stage || !cloud) return null;

    const sphereFacets = [
      { projectKey: "lupon", tag: "Web App", facet: "Survey Workflow", shortTitle: "Lupon Survey" },
      { projectKey: "cinephile", tag: "UI/UX Design", facet: "Cinema Booking", shortTitle: "Cinephile UI" },
      { projectKey: "farewell", tag: "Graphic Design", facet: "Event Pubmat", shortTitle: "Farewell, G2" },
      { projectKey: "lupon", tag: "Data Management", facet: "Member Records", shortTitle: "Lupon Data" },
      { projectKey: "cinephile", tag: "Booking System", facet: "Seat Selection", shortTitle: "Seat Map Flow" },
      { projectKey: "farewell", tag: "Publication", facet: "Typography", shortTitle: "G2 Typography" },
      { projectKey: "lupon", tag: "Web App", facet: "Clean Reporting", shortTitle: "Survey Reports" },
      { projectKey: "cinephile", tag: "UI/UX Design", facet: "Showtime Picker", shortTitle: "Showtimes UI" },
      { projectKey: "farewell", tag: "Graphic Design", facet: "Visual Layout", shortTitle: "Pubmat Layout" },
      { projectKey: "lupon", tag: "Data Management", facet: "Fast Entry", shortTitle: "Survey Entry" },
      { projectKey: "cinephile", tag: "Interactive", facet: "Reservation Flow", shortTitle: "Ticket Reserve" },
      { projectKey: "farewell", tag: "Publication", facet: "Color Hierarchy", shortTitle: "G2 Color Grid" },
      { projectKey: "lupon", tag: "Web App", facet: "System Dashboard", shortTitle: "Lupon System" },
      { projectKey: "cinephile", tag: "UI/UX Design", facet: "High-Fidelity", shortTitle: "Cinephile App" },
      { projectKey: "farewell", tag: "Graphic Design", facet: "Commemorative", shortTitle: "G2 Tribute" },
      { projectKey: "lupon", tag: "Data Management", facet: "Cooperative Ops", shortTitle: "Lupon Portal" },
      { projectKey: "cinephile", tag: "Booking System", facet: "Movie Browsing", shortTitle: "Film Catalog" },
      { projectKey: "farewell", tag: "Publication", facet: "Social Release", shortTitle: "Farewell Print" },
    ];

    const total = sphereFacets.length;
    const clamp = (val, min, max) => Math.min(max, Math.max(min, val));
    const maxPitch = 0.28;

    const nodes = sphereFacets.map((item, idx) => {
      const project = projectsCatalog[item.projectKey];
      // Arrange across two staggered spherical latitude arcs (20 deg apart horizontally)
      const lon = idx * ((Math.PI * 2) / total);
      const lat = idx % 2 === 0 ? -0.175 : 0.175;
      const ux = Math.cos(lat) * Math.sin(lon);
      const uy = Math.sin(lat);
      const uz = Math.cos(lat) * Math.cos(lon);

      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "sphere-tile";
      tile.setAttribute("aria-label", `${project.title} (${item.facet})`);

      const img = document.createElement("img");
      img.className = "sphere-tile-img";
      img.src = project.image;
      img.alt = "";
      img.draggable = false;
      img.loading = "lazy";

      const scrim = document.createElement("span");
      scrim.className = "sphere-tile-scrim";

      const facetEl = document.createElement("span");
      facetEl.className = "sphere-tile-facet";
      facetEl.textContent = `${item.tag} · ${item.facet}`;

      const nameEl = document.createElement("span");
      nameEl.className = "sphere-tile-name";
      nameEl.textContent = item.shortTitle;

      scrim.append(facetEl, nameEl);
      tile.append(img, scrim);

      tile.addEventListener("click", (e) => {
        if (dragMoved) {
          e.preventDefault();
          return;
        }
        openProjectDrawer(project, tile);
      });

      cloud.appendChild(tile);

      return {
        idx,
        item,
        project,
        ux,
        uy,
        uz,
        tile,
      };
    });

    let radius = 560;
    let rotX = 0;
    let rotY = 0;
    let velX = 0;
    let velY = 0;
    let targetRotX = 0;
    let targetRotY = 0;
    let isSnapping = false;
    let isDragging = false;
    let isHovering = false;
    let dragMoved = false;
    let pointerId = null;
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let autoOrbit = !reducedMotion;
    let isViewVisible = !projectGallery?.hidden;
    let isInViewport = true;
    let activeIdx = 0;
    let rafId = 0;

    function updateAutoButton() {
      if (!autoBtn) return;
      autoBtn.setAttribute("aria-pressed", String(autoOrbit));
      autoBtn.textContent = `Auto-Glide: ${autoOrbit ? "On" : "Off"}`;
    }
    updateAutoButton();

    function measureRadius() {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      radius = clamp(Math.round(Math.max(rect.width * 0.56, rect.height * 0.88)), 340, 610);
    }

    function updateHud(frontNode) {
      if (!frontNode) return;
      if (activeTagEl) activeTagEl.textContent = frontNode.item.tag;
      if (activeCounterEl) {
        activeCounterEl.textContent = `${String(frontNode.idx + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
      }
      if (activeTitleEl) activeTitleEl.textContent = frontNode.project.title;
    }

    function snapToIndex(nextIndex) {
      const wrapped = ((nextIndex % total) + total) % total;
      const node = nodes[wrapped];
      if (!node) return;
      const desiredY = Math.atan2(-node.ux, node.uz);
      const rXZ = Math.hypot(node.ux, node.uz);
      const desiredX = clamp(Math.atan2(node.uy, rXZ), -maxPitch, maxPitch);
      const deltaY =
        ((((desiredY - rotY) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

      targetRotY = rotY + deltaY;
      targetRotX = desiredX;
      velX = 0;
      velY = 0;
      isSnapping = true;
      activeIdx = wrapped;
      if (reducedMotion) {
        rotX = targetRotX;
        rotY = targetRotY;
        isSnapping = false;
        renderFrame();
      } else {
        ensureLoop();
      }
    }

    function renderFrame() {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      let frontNode = null;
      let maxZ = -Infinity;

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const x1 = node.ux * cosY + node.uz * sinY;
        const z1 = -node.ux * sinY + node.uz * cosY;
        const y1 = node.uy;

        const y2 = y1 * cosX - z1 * sinX;
        const z2 = y1 * sinX + z1 * cosX;
        const x2 = x1;

        if (z2 > maxZ) {
          maxZ = z2;
          frontNode = node;
        }

        // Only render front curved dome arc; hide back hemisphere so it never looks like a globe
        if (z2 <= 0.16) {
          node.tile.style.opacity = "0";
          node.tile.style.visibility = "hidden";
          node.tile.style.pointerEvents = "none";
          continue;
        }

        const yawDeg = ((Math.atan2(x2, z2) * 180) / Math.PI) * 0.76;
        const pitchDeg = ((-Math.asin(clamp(y2, -1, 1)) * 180) / Math.PI) * 0.76;
        const scale = 0.88 + z2 * 0.14;
        const opacity = clamp((z2 - 0.16) / 0.36, 0, 1);

        const tx = (x2 * radius).toFixed(2);
        const ty = (y2 * radius).toFixed(2);
        const tz = ((z2 - 1) * radius).toFixed(2);

        node.tile.style.visibility = "visible";
        node.tile.style.transform =
          `translate3d(${tx}px, ${ty}px, ${tz}px) ` +
          `rotateY(${yawDeg.toFixed(2)}deg) ` +
          `rotateX(${pitchDeg.toFixed(2)}deg) ` +
          `scale(${scale.toFixed(3)})`;
        node.tile.style.opacity = opacity.toFixed(3);
        node.tile.style.zIndex = String(Math.round(z2 * 200));
        node.tile.style.pointerEvents = z2 > 0.32 ? "auto" : "none";
      }

      if (frontNode && frontNode.idx !== activeIdx) {
        nodes[activeIdx]?.tile.classList.remove("is-front");
        activeIdx = frontNode.idx;
        frontNode.tile.classList.add("is-front");
        updateHud(frontNode);
      } else if (frontNode && !frontNode.tile.classList.contains("is-front")) {
        frontNode.tile.classList.add("is-front");
        updateHud(frontNode);
      }
    }

    function step() {
      rafId = 0;
      if (!isViewVisible || !isInViewport || document.hidden) return;

      if (!isDragging) {
        if (isSnapping) {
          const dx = targetRotX - rotX;
          const dy = targetRotY - rotY;
          rotX += dx * 0.14;
          rotY += dy * 0.14;
          if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002) {
            rotX = targetRotX;
            rotY = targetRotY;
            isSnapping = false;
          }
        } else {
          rotY += velY;
          rotX = clamp(rotX + velX, -maxPitch, maxPitch);
          velX *= 0.92;
          velY *= 0.92;
          if (Math.abs(velX) < 0.0001) velX = 0;
          if (Math.abs(velY) < 0.0001) velY = 0;

          if (autoOrbit && !isHovering && !reducedMotion) {
            rotY -= 0.0016;
          }
        }
      }

      renderFrame();

      if (
        !reducedMotion &&
        (autoOrbit || isDragging || isSnapping || Math.abs(velX) > 0.0002 || Math.abs(velY) > 0.0002)
      ) {
        rafId = window.requestAnimationFrame(step);
      }
    }

    function ensureLoop() {
      if (!rafId && !reducedMotion && isViewVisible && isInViewport && !document.hidden) {
        rafId = window.requestAnimationFrame(step);
      }
    }

    stage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      isSnapping = false;
      dragMoved = false;
      pointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      startX = e.clientX;
      startY = e.clientY;
      velX = 0;
      velY = 0;
      stage.classList.add("is-dragging");
      ensureLoop();
    });

    window.addEventListener("pointermove", (e) => {
      if (!isDragging || e.pointerId !== pointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (!dragMoved && Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
        dragMoved = true;
      }

      const sensitivity = 0.0036;
      velY = dx * sensitivity;
      velX = -dy * sensitivity * 0.65;
      rotY += velY;
      rotX = clamp(rotX + velX, -maxPitch, maxPitch);

      if (reducedMotion) renderFrame();
    });

    function endDrag(e) {
      if (!isDragging || (e.pointerId !== undefined && e.pointerId !== pointerId)) return;
      isDragging = false;
      pointerId = null;
      stage.classList.remove("is-dragging");
      window.setTimeout(() => {
        dragMoved = false;
      }, 0);
      ensureLoop();
    }

    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);

    stage.addEventListener("pointerenter", () => {
      isHovering = true;
    });
    stage.addEventListener("pointerleave", () => {
      isHovering = false;
      ensureLoop();
    });

    stage.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        snapToIndex(activeIdx + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        snapToIndex(activeIdx - 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        isSnapping = false;
        rotX = clamp(rotX + 0.12, -maxPitch, maxPitch);
        renderFrame();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        isSnapping = false;
        rotX = clamp(rotX - 0.12, -maxPitch, maxPitch);
        renderFrame();
      } else if ((e.key === "Enter" || e.key === " ") && e.target === stage) {
        e.preventDefault();
        const front = nodes[activeIdx];
        if (front) openProjectDrawer(front.project, stage);
      }
    });

    prevBtn?.addEventListener("click", () => snapToIndex(activeIdx - 1));
    nextBtn?.addEventListener("click", () => snapToIndex(activeIdx + 1));

    autoBtn?.addEventListener("click", () => {
      autoOrbit = !autoOrbit;
      updateAutoButton();
      if (autoOrbit) ensureLoop();
    });

    inspectBtn?.addEventListener("click", () => {
      const front = nodes[activeIdx];
      if (front) openProjectDrawer(front.project, inspectBtn);
    });

    if ("IntersectionObserver" in window && projectGallery) {
      const visObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            isInViewport = entry.isIntersecting;
            if (isInViewport) {
              ensureLoop();
            }
          });
        },
        { threshold: 0.05 }
      );
      visObserver.observe(projectGallery);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) ensureLoop();
    });

    window.addEventListener(
      "resize",
      () => {
        measureRadius();
        renderFrame();
      },
      { passive: true }
    );

    measureRadius();
    snapToIndex(0);
    renderFrame();
    ensureLoop();

    return {
      refreshLayout() {
        measureRadius();
        renderFrame();
        ensureLoop();
      },
      setVisible(visible) {
        isViewVisible = visible;
        if (visible) {
          measureRadius();
          renderFrame();
          ensureLoop();
        }
      },
    };
  }

  sphereApi = initSphereGallery();

  /* ---------------------------------------------------------
     6. Detail Slide-Over Drawer
     --------------------------------------------------------- */
  function openProjectDrawer(project, trigger) {
    if (!project || !modal) return;
    lastTrigger = trigger || null;

    if (modalPreviewWrap && modalImage) {
      if (project.image) {
        modalImage.src = project.image;
        modalImage.alt = project.title;
        modalPreviewWrap.hidden = false;
      } else {
        modalPreviewWrap.hidden = true;
      }
    }

    modalCategory.textContent = project.category;
    modalTitle.textContent = project.title;
    modalSummary.textContent = project.summary;
    modalStack.textContent = project.stack;

    modalList.innerHTML = "";
    (project.details || []).forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      modalList.appendChild(li);
    });

    modal.hidden = false;
    modalClose?.focus();
  }

  function openDrawer(folder, file, trigger) {
    if (file.projectKey && projectsCatalog[file.projectKey]) {
      openProjectDrawer(projectsCatalog[file.projectKey], trigger);
      return;
    }

    openProjectDrawer(
      {
        title: file.name,
        category: folder.label,
        image: file.src || "",
        summary: `${file.meta} · Stored inside ${folder.label}.`,
        details: folder.files.map((item) => `${item.name} (${item.meta})`),
        stack: `Folder: ${folder.label} · Tone: ${folder.tone}`,
      },
      trigger
    );
  }

  document.addEventListener("portfolio-folder-open-item", (event) => {
    const detail = event.detail;
    if (detail?.folder && detail?.file) openDrawer(detail.folder, detail.file, detail.trigger);
  });

  function closeDrawer() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    lastTrigger?.focus();
  }

  modalClose?.addEventListener("click", closeDrawer);
  modalBackdrop?.addEventListener("click", closeDrawer);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDrawer();
      setMenuOpen(false);
    }
  });

  /* ---------------------------------------------------------
     7. Copy Email & Contact Form Email Delivery
     --------------------------------------------------------- */
  const RECIPIENT_EMAIL = "ciandelacruz10@gmail.com";
  const copyBtn = document.getElementById("copy-email-btn");
  const emailLink = document.getElementById("email-link");
  const directComposeLink = document.getElementById("direct-compose-link");

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (!ok) throw new Error("Copy failed");
  }

  copyBtn?.addEventListener("click", async () => {
    const email = emailLink?.textContent.trim() || RECIPIENT_EMAIL;
    try {
      await copyToClipboard(email);
      copyBtn.textContent = "Copied";
      window.setTimeout(() => {
        copyBtn.textContent = "Copy";
      }, 1800);
    } catch {
      copyBtn.textContent = email;
    }
  });

  const contactForm = document.getElementById("contact-form");
  const nameInput = document.getElementById("name");
  const emailInput = document.getElementById("email");
  const messageInput = document.getElementById("message");
  const submitBtn = document.getElementById("submit-btn");
  const formStatus = document.getElementById("form-status");
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function buildMailtoHref(name, email, message) {
    const subject = name ? `Portfolio Inquiry from ${name}` : "Portfolio Inquiry";
    const lines = [];
    if (name) lines.push(`Name: ${name}`);
    if (email) lines.push(`Email: ${email}`);
    if (message) lines.push("", message);
    return `mailto:${RECIPIENT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
  }

  function updateDirectComposeHref() {
    if (!directComposeLink) return;
    directComposeLink.href = buildMailtoHref(
      nameInput?.value.trim() || "",
      emailInput?.value.trim() || "",
      messageInput?.value.trim() || ""
    );
  }

  function setFieldError(input, errorId, message) {
    if (!input) return;
    const field = input.closest(".field");
    const errEl = document.getElementById(errorId);
    field?.classList.toggle("has-error", Boolean(message));
    if (errEl) errEl.textContent = message || "";
  }

  function validateName() {
    const val = nameInput?.value.trim() || "";
    if (!val) {
      setFieldError(nameInput, "nameError", "Please enter your name.");
      return false;
    }
    if (val.length < 2) {
      setFieldError(nameInput, "nameError", "Name must be at least 2 characters.");
      return false;
    }
    setFieldError(nameInput, "nameError", "");
    return true;
  }

  function validateEmail() {
    const val = emailInput?.value.trim() || "";
    if (!val) {
      setFieldError(emailInput, "emailError", "Please enter your email address.");
      return false;
    }
    if (!emailRegex.test(val)) {
      setFieldError(emailInput, "emailError", "Please enter a valid email address (e.g., name@example.com).");
      return false;
    }
    setFieldError(emailInput, "emailError", "");
    return true;
  }

  function validateMessage() {
    const val = messageInput?.value.trim() || "";
    if (!val) {
      setFieldError(messageInput, "messageError", "Please enter a message.");
      return false;
    }
    if (val.length < 10) {
      setFieldError(messageInput, "messageError", "Message should be at least 10 characters long.");
      return false;
    }
    setFieldError(messageInput, "messageError", "");
    return true;
  }

  nameInput?.addEventListener("blur", validateName);
  nameInput?.addEventListener("input", () => {
    updateDirectComposeHref();
    if (nameInput.closest(".field")?.classList.contains("has-error")) validateName();
  });

  emailInput?.addEventListener("blur", validateEmail);
  emailInput?.addEventListener("input", () => {
    updateDirectComposeHref();
    if (emailInput.closest(".field")?.classList.contains("has-error")) validateEmail();
  });

  messageInput?.addEventListener("blur", validateMessage);
  messageInput?.addEventListener("input", () => {
    updateDirectComposeHref();
    if (messageInput.closest(".field")?.classList.contains("has-error")) validateMessage();
  });

  function showMailtoFallback(name, email, message, noteText) {
    if (!formStatus) return;
    const mailtoHref = buildMailtoHref(name, email, message);
    formStatus.className = "form-status-banner show-success";
    formStatus.textContent = "";

    const msg = document.createElement("p");
    msg.textContent = noteText;

    const actions = document.createElement("div");
    actions.className = "status-actions";

    const mailLink = document.createElement("a");
    mailLink.href = mailtoHref;
    mailLink.className = "status-link-btn";
    mailLink.textContent = "Open Email App";

    const copyMsgBtn = document.createElement("button");
    copyMsgBtn.type = "button";
    copyMsgBtn.className = "status-link-btn";
    copyMsgBtn.textContent = "Copy Message";
    copyMsgBtn.addEventListener("click", async () => {
      try {
        await copyToClipboard(`To: ${RECIPIENT_EMAIL}\nFrom: ${name} <${email}>\n\n${message}`);
        copyMsgBtn.textContent = "Copied!";
      } catch {
        copyMsgBtn.textContent = "Copy failed";
      }
    });

    actions.append(mailLink, copyMsgBtn);
    formStatus.append(msg, actions);

    // Launch default mail client on local file:// or fallback
    window.location.href = mailtoHref;
  }

  contactForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (formStatus) {
      formStatus.className = "form-status-banner";
      formStatus.textContent = "";
    }

    const ok = Boolean(validateName() & validateEmail() & validateMessage());
    if (!ok) {
      if (formStatus) {
        formStatus.classList.add("show-error");
        formStatus.textContent = "Please correct the errors in the form before submitting.";
      }
      return;
    }

    const name = nameInput?.value.trim() || "";
    const email = emailInput?.value.trim() || "";
    const message = messageInput?.value.trim() || "";
    const honey = contactForm.querySelector('input[name="_honey"]')?.value || "";

    if (honey) {
      contactForm.reset();
      return;
    }

    const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
    if (!isHttp) {
      showMailtoFallback(
        name,
        email,
        message,
        `Opening your email app to send to ${RECIPIENT_EMAIL} (or copy your message below).`
      );
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";
    }

    try {
      const response = await fetch(`https://formsubmit.co/ajax/${RECIPIENT_EMAIL}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          message,
          _subject: `Portfolio Inquiry from ${name}`,
          _replyto: email,
          _template: "table",
        }),
      });

      const data = await response.json().catch(() => ({}));
      const sent = response.ok && (data.success === true || data.success === "true");

      if (sent) {
        if (formStatus) {
          formStatus.classList.add("show-success");
          formStatus.textContent = "";
          const strong = document.createElement("strong");
          strong.textContent = `Thank you, ${name}!`;
          formStatus.append(strong, ` Your message was sent directly to ${RECIPIENT_EMAIL}.`);
        }
        contactForm.reset();
        updateDirectComposeHref();
      } else {
        const needsActivation = typeof data.message === "string" && data.message.toLowerCase().includes("activation");
        showMailtoFallback(
          name,
          email,
          message,
          needsActivation
            ? `First-time FormSubmit activation was sent to ${RECIPIENT_EMAIL}. Meanwhile, click Open Email App below to send now.`
            : `Could not reach the mail relay right now — use Open Email App or Copy Message below to send to ${RECIPIENT_EMAIL}.`
        );
      }
    } catch {
      showMailtoFallback(
        name,
        email,
        message,
        `Network unavailable for direct relay — opening your email app to send to ${RECIPIENT_EMAIL}.`
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Send Message";
      }
    }
  });
})();
