(function () {
  const site = window.PORTFOLIO_SITE || null;
  const projects = window.PORTFOLIO_PROJECTS || [];
  const archive = window.PORTFOLIO_ARCHIVE || [];
  const page = document.body.dataset.page;
  let revealObserver = null;

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Hydrate shared branding & footer from CMS site config
  if (site) {
    document.querySelectorAll(".wordmark, .footer-wordmark").forEach((el) => {
      if (site.wordmark) el.textContent = site.wordmark;
    });
    const footerTag = document.querySelector(".footer-tagline");
    if (footerTag && site.footerTagline) footerTag.textContent = site.footerTagline;
    const footerCopy = document.querySelector(".footer-bottom span");
    if (footerCopy && site.footerCopyright) footerCopy.textContent = site.footerCopyright;
  }

  function observeReveals() {
    if (revealObserver) revealObserver.disconnect();
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => revealObserver.observe(el));
  }

  function renderCard(p, ratioClass) {
    const posStyle = p.objectPosition ? `style="object-position: ${p.objectPosition};"` : "";
    let mediaHtml = "";
    if (p.localVideo) {
      mediaHtml = `
        <video
          src="${p.localVideo}"
          poster="${p.heroImage}"
          autoplay
          muted
          loop
          playsinline
          preload="metadata"
        ></video>
        ${p.badge ? `<span class="media-badge">${p.badge}</span>` : ""}
      `;
    } else if (p.heroImage) {
      mediaHtml = `
        <img src="${p.heroImage}" alt="${p.title}" class="img-primary" loading="lazy" ${posStyle} />
        ${p.hoverImage && p.hoverImage !== p.heroImage ? `<img src="${p.hoverImage}" alt="${p.title} hover" class="img-secondary" loading="lazy" ${posStyle} />` : ""}
      `;
    } else {
      mediaHtml = `
        <div class="typo-tile">
          <span class="typo-tile-year">${p.year || "2026"}</span>
          <span class="typo-tile-title">${p.title}</span>
          <span class="typo-tile-desc">${p.summary || p.intro || ""}</span>
        </div>
      `;
    }

    const cardRatio = p.heroRatio ? `ratio-${p.heroRatio}` : ratioClass;

    return `
      <a href="project.html?id=${encodeURIComponent(p.id)}" class="project-card" data-reveal>
        <div class="project-media ${cardRatio}">
          ${mediaHtml}
        </div>
        <div class="project-meta">
          <span class="project-title">${p.title}</span>
          <span class="project-category">${p.category}</span>
        </div>
      </a>
    `;
  }

  // =========================================
  // FULLSCREEN PASSWORD GATE (Empty password = Enter opens immediately)
  // =========================================
  function initPasswordGate() {
    const gate = document.getElementById("password-gate");
    if (!gate) return;

    const requiredPassword = (site && typeof site.gatePassword === "string") ? site.gatePassword.trim() : "";
    const storageKey = "atd_portfolio_unlocked";
    const bgVideo = document.getElementById("gate-bg-video");
    const form = document.getElementById("gate-form");
    const input = document.getElementById("gate-input");
    const errorEl = document.getElementById("gate-error");

    function unlock(immediate = false) {
      sessionStorage.setItem(storageKey, "1");
      if (immediate) {
        gate.style.display = "none";
      } else {
        gate.classList.add("is-unlocked");
        setTimeout(() => {
          gate.style.display = "none";
        }, 560);
      }
      document.body.style.overflow = "";
      if (bgVideo) bgVideo.pause();
    }

    if (sessionStorage.getItem(storageKey) === "1") {
      unlock(true);
      return;
    }

    document.body.style.overflow = "hidden";
    if (input) {
      input.placeholder = requiredPassword
        ? "Passwort eingeben"
        : "Passwort (aktuell offen — Enter)";
      setTimeout(() => input.focus(), 50);
    }

    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (input?.value || "").trim();
      if (!requiredPassword || val === requiredPassword) {
        if (errorEl) errorEl.hidden = true;
        unlock(false);
      } else {
        if (errorEl) errorEl.hidden = false;
        input?.select();
      }
    });
  }

  initPasswordGate();

  // =========================================
  // HOME PAGE LOGIC
  // =========================================
  if (page === "home") {
    // Hydrate Home sections dynamically from CMS config when present
    if (site) {
      const heroEl = document.querySelector(".statement-text");
      if (heroEl && Array.isArray(site.heroLines) && site.heroLines.length) {
        heroEl.innerHTML = site.heroLines.map(escapeHtml).join("<br />");
      }

      const filterGroup = document.querySelector(".filter-group");
      if (filterGroup && Array.isArray(site.filters) && site.filters.length) {
        filterGroup.innerHTML = [
          `<button class="filter-btn is-active" type="button" data-filter="all" role="tab" aria-selected="true">ALL WORKS</button>`,
          ...site.filters.map(
            (f) =>
              `<button class="filter-btn" type="button" data-filter="${escapeHtml(f)}" role="tab" aria-selected="false">${escapeHtml(f).toUpperCase()}</button>`
          )
        ].join("");
      }

      const aboutStmt = document.querySelector(".about-statement-text");
      if (aboutStmt && Array.isArray(site.aboutStatementLines) && site.aboutStatementLines.length) {
        aboutStmt.innerHTML = site.aboutStatementLines.map(escapeHtml).join("<br />");
      }

      const aboutImg = document.querySelector(".about-portrait img");
      if (aboutImg && site.aboutPortrait) aboutImg.src = site.aboutPortrait;

      const aboutName = document.querySelector(".about-identity h3");
      if (aboutName && site.aboutName) aboutName.textContent = site.aboutName;

      const aboutRole = document.querySelector(".about-role");
      if (aboutRole && site.aboutRole) aboutRole.textContent = site.aboutRole;

      const aboutContent = document.querySelector(".about-content");
      if (aboutContent && Array.isArray(site.aboutBio)) {
        aboutContent.querySelectorAll(".about-bio").forEach((n) => n.remove());
        const extraEl = document.getElementById("about-extra");
        site.aboutBio.forEach((txt) => {
          const p = document.createElement("p");
          p.className = "about-bio";
          p.textContent = txt;
          aboutContent.insertBefore(p, extraEl);
        });
      }

      const aboutExtraEl = document.getElementById("about-extra");
      if (aboutExtraEl && (site.aboutTools || site.aboutLanguages)) {
        aboutExtraEl.innerHTML = `
          ${site.aboutTools ? `<p><strong>Tools &amp; Kamera:</strong> ${escapeHtml(site.aboutTools)}</p>` : ""}
          ${site.aboutLanguages ? `<p style="margin-top: 8px;"><strong>Sprachen:</strong> ${escapeHtml(site.aboutLanguages)}</p>` : ""}
        `;
      }

      const servicesTitle = document.querySelector(".services-title");
      if (servicesTitle && site.servicesHeading) servicesTitle.textContent = site.servicesHeading;

      const servicesList = document.querySelector(".services-list");
      if (servicesList && Array.isArray(site.services) && site.services.length) {
        servicesList.innerHTML = site.services
          .map(
            (s, idx) => `
            <div class="service-item${idx === 0 ? " is-open" : ""}" data-reveal>
              <button class="service-trigger" type="button" aria-expanded="${idx === 0 ? "true" : "false"}">
                <span class="service-index">${String(idx + 1).padStart(2, "0")}</span>
                <h3 class="service-name">${escapeHtml(s.title)}</h3>
                <span class="service-icon" aria-hidden="true"></span>
              </button>
              <div class="service-body">
                <p>${escapeHtml(s.description)}</p>
              </div>
            </div>
          `
          )
          .join("");
      }
    }

    const container = document.getElementById("works-container");
    const countEl = document.getElementById("works-count");
    const filterBtns = document.querySelectorAll(".filter-btn");
    const desktopMQ = window.matchMedia("(min-width: 1200px)");
    let currentFilter = "all";

    function matchesFilter(item, filter) {
      if (filter === "all") return true;
      if (Array.isArray(item.filters)) return item.filters.includes(filter);
      return item.filter === filter;
    }

    function renderWorks(filter) {
      currentFilter = filter;
      if (!container) return;

      if (filter === "all") {
        if (desktopMQ.matches) {
          // Desktop (>= 1200px): exact 5-project REC hero (Row 1: 1 large + 2 smaller, Row 2: 2 tiles)
          const heroFive = projects.slice(0, 5);
          if (countEl) {
            countEl.textContent = `${String(heroFive.length).padStart(2, "0")} WORKS`;
          }
          let html = "";
          if (heroFive.length >= 3) {
            html += `<div class="works-row-3">
              ${renderCard(heroFive[0], "ratio-tall")}
              ${renderCard(heroFive[1], "ratio-med")}
              ${renderCard(heroFive[2], "ratio-med")}
            </div>`;
          } else {
            html += `<div class="works-grid-filtered">
              ${heroFive.map((p) => renderCard(p, "ratio-square")).join("")}
            </div>`;
          }
          if (heroFive.length > 3) {
            html += `<div class="works-row-2">
              ${heroFive.slice(3, 5).map((p) => renderCard(p, "ratio-hero-pair")).join("")}
            </div>`;
          }
          container.innerHTML = html;
        } else {
          // Tablet (810-1199px) & Mobile (<= 809px): dynamically expands to the first 6 projects
          const responsiveSix = projects.slice(0, 6);
          if (countEl) {
            countEl.textContent = `${String(responsiveSix.length).padStart(2, "0")} WORKS`;
          }
          container.innerHTML = `<div class="works-grid-filtered">
            ${responsiveSix.map((p) => renderCard(p, "ratio-square")).join("")}
          </div>`;
        }
        observeReveals();
        return;
      }

      // Filtered category view: show all matching projects + archive items
      const projectMatches = projects.filter((p) => matchesFilter(p, filter));
      const archiveMatches = archive.filter((a) => matchesFilter(a, filter));
      const list = [...projectMatches, ...archiveMatches];

      if (countEl) {
        countEl.textContent = `${String(list.length).padStart(2, "0")} WORKS`;
      }

      container.innerHTML = `<div class="works-grid-filtered">
        ${list.map((p) => renderCard(p, "ratio-square")).join("")}
      </div>`;

      observeReveals();
    }

    function applyFilter(filter) {
      filterBtns.forEach((btn) => {
        const active = btn.dataset.filter === filter;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      renderWorks(filter);
    }

    desktopMQ.addEventListener("change", () => {
      if (currentFilter === "all") renderWorks("all");
    });

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => applyFilter(btn.dataset.filter));
    });

    document.querySelectorAll("[data-nav-filter]").forEach((link) => {
      link.addEventListener("click", () => applyFilter(link.dataset.navFilter));
    });

    // Render archive rows
    const archiveList = document.getElementById("archive-list");
    if (archiveList) {
      archiveList.innerHTML = archive
        .map(
          (item) => `
          <a href="project.html?id=${encodeURIComponent(item.id)}" class="archive-row">
            <span class="archive-year">${item.year}</span>
            <span class="archive-title">${item.title}</span>
            <span class="archive-desc">${item.summary}</span>
            <span class="archive-arrow" aria-hidden="true">↗</span>
          </a>
        `
        )
        .join("");
    }

    // About MORE INFOS toggle
    const moreBtn = document.getElementById("more-infos-btn");
    const aboutExtra = document.getElementById("about-extra");
    moreBtn?.addEventListener("click", () => {
      const expanded = moreBtn.getAttribute("aria-expanded") === "true";
      moreBtn.setAttribute("aria-expanded", String(!expanded));
      moreBtn.textContent = expanded ? "MORE INFOS" : "LESS INFOS";
      aboutExtra.hidden = expanded;
    });

    // Services accordion
    const serviceItems = document.querySelectorAll(".service-item");
    serviceItems.forEach((item) => {
      const trigger = item.querySelector(".service-trigger");
      trigger?.addEventListener("click", () => {
        const isOpen = item.classList.contains("is-open");
        serviceItems.forEach((el) => {
          el.classList.remove("is-open");
          el.querySelector(".service-trigger")?.setAttribute("aria-expanded", "false");
        });
        if (!isOpen) {
          item.classList.add("is-open");
          trigger.setAttribute("aria-expanded", "true");
        }
      });
    });

    renderWorks("all");
  }

  // =========================================
  // PROJECT DETAIL PAGE LOGIC (100% peau-nue)
  // =========================================
  if (page === "project") {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || (projects[0] && projects[0].id);
    const allItems = [...projects, ...archive];
    const current = allItems.find((p) => p.id === id) || projects[0];

    if (current) {
      document.title = `${current.title} — ATD Portfolio`;

      const introEl = document.getElementById("project-intro");
      const titleEl = document.getElementById("meta-title");
      const catEl = document.getElementById("meta-category");
      const yearEl = document.getElementById("meta-year");
      const clientEl = document.getElementById("meta-client");
      const heroEl = document.getElementById("project-hero-media");
      const aboutCol = document.getElementById("project-about-col");
      const galleryEl = document.getElementById("project-gallery-band");
      const nextGrid = document.getElementById("next-projects-grid");

      if (introEl) introEl.textContent = current.intro || current.summary || "";
      if (titleEl) titleEl.textContent = current.title;
      if (catEl) catEl.textContent = current.category || "";
      if (yearEl) yearEl.textContent = current.year || "2026";
      if (clientEl) clientEl.textContent = current.client || "Personal Project";

      const paras = (current.about || []).map((t) => `<p>${t}</p>`).join("");
      const cta = current.url
        ? `<div style="margin-top: 8px;"><a href="${current.url}" target="_blank" rel="noopener noreferrer" class="rect-btn rect-btn--dark">${current.urlLabel || "Open Live Link ↗"}</a></div>`
        : "";
      const aboutHtml = `<span class="mono-label">About</span>${paras}${cta}`;

      // Full-bleed hero media (or 9:16 vertical video left + About right)
      if (heroEl) {
        const detailSrc = current.detailHeroImage || current.heroImage;
        const detailPos = current.detailObjectPosition || current.objectPosition || "center center";
        if (current.localVideo && current.isVerticalVideo) {
          heroEl.classList.add("project-hero-media--vertical");
          heroEl.innerHTML = `
            <div class="project-vertical-split">
              <div class="project-vertical-player">
                <video src="${current.localVideo}" poster="${detailSrc || ""}" autoplay muted loop playsinline controls></video>
              </div>
              <div class="project-vertical-about">
                ${aboutHtml}
              </div>
            </div>
          `;
          const aboutBand = document.querySelector(".project-about-band");
          if (aboutBand) aboutBand.style.display = "none";
        } else if (current.localVideo) {
          heroEl.innerHTML = `
            <div class="project-hero-video">
              <video src="${current.localVideo}" poster="${detailSrc || ""}" autoplay muted loop playsinline controls></video>
            </div>
          `;
          if (aboutCol) aboutCol.innerHTML = aboutHtml;
        } else if (detailSrc) {
          if (current.detailRatio) heroEl.classList.add(`ratio-${current.detailRatio}`);
          heroEl.innerHTML = `<img src="${detailSrc}" alt="${current.title}" style="object-position: ${detailPos};" />`;
          if (aboutCol) aboutCol.innerHTML = aboutHtml;
        } else {
          heroEl.style.display = "none";
          if (aboutCol) aboutCol.innerHTML = aboutHtml;
        }
      }

      // Editorial Gallery (supports string or {src, format: "portrait"|"wide"})
      if (galleryEl) {
        const rawImgs = current.gallery || [];
        const imgs = rawImgs.filter((item) => {
          const src = typeof item === "string" ? item : item.src;
          return src !== current.heroImage || rawImgs.length > 1;
        });
        if (imgs.length) {
          galleryEl.innerHTML = imgs
            .map((item, i) => {
              const src = typeof item === "string" ? item : item.src;
              const fmt = typeof item === "string" ? "" : item.format || "";
              const clsMap = {
                wide: "gallery-wide",
                portrait: "gallery-portrait",
                landscape: "gallery-landscape",
                square: "gallery-square"
              };
              const cls = clsMap[fmt] || "";
              return `<img src="${src}" alt="${current.title} Bild ${i + 1}" class="${cls}" loading="lazy" />`;
            })
            .join("");
        } else {
          galleryEl.style.display = "none";
        }
      }

      // Next 2 projects in exact 50/50 split
      if (nextGrid && projects.length >= 2) {
        const idx = projects.findIndex((p) => p.id === current.id);
        const startIdx = idx === -1 ? 0 : idx + 1;
        const nextTwo = [
          projects[startIdx % projects.length],
          projects[(startIdx + 1) % projects.length]
        ];
        nextGrid.innerHTML = nextTwo.map((p) => renderCard(p, "ratio-square")).join("");
      }
    }
  }

  // =========================================
  // MOBILE MENU
  // =========================================
  const menuToggle = document.querySelector(".menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");
  const mobileLinks = document.querySelectorAll(".mobile-link");

  function setMenuOpen(open) {
    menuToggle?.setAttribute("aria-expanded", String(open));
    mobileMenu?.setAttribute("aria-hidden", String(!open));
    mobileMenu?.classList.toggle("is-open", open);
    document.body.style.overflow = open ? "hidden" : "";
  }

  menuToggle?.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    setMenuOpen(!isOpen);
  });

  mobileLinks.forEach((link) => {
    link.addEventListener("click", () => setMenuOpen(false));
  });

  // =========================================
  // FRAMER APPEAR & SCROLL ANIMATIONS
  // =========================================
  function initAppear() {
    const headerEls = [
      document.querySelector(".wordmark"),
      ...document.querySelectorAll(".nav-center .nav-link"),
      document.querySelector(".header-right .rect-btn")
    ].filter(Boolean);

    headerEls.forEach((el, idx) => {
      el.setAttribute("data-appear", "down");
      el.style.transitionDelay = `${idx * 55}ms`;
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-visible")));
    });

    const upEls = [
      document.querySelector(".statement-text"),
      ...document.querySelectorAll('[data-appear="up"]')
    ].filter(Boolean);

    upEls.forEach((el, idx) => {
      el.setAttribute("data-appear", "up");
      el.style.transitionDelay = `${120 + idx * 80}ms`;
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-visible")));
    });
  }

  initAppear();
  observeReveals();

  // =========================================
  // LENIS-STYLE INERTIA SMOOTH SCROLL (Matches rec.framer.photos)
  // =========================================
  function initSmoothScroll() {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (prefersReduced || isTouch) return;

    document.documentElement.classList.add("lenis", "lenis-smooth");

    let currentY = window.scrollY;
    let targetY = window.scrollY;
    let rafId = null;
    let lastTime = performance.now();

    function getMaxScroll() {
      return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    }

    function clamp(val) {
      return Math.max(0, Math.min(getMaxScroll(), val));
    }

    function tick(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Frame-rate-independent exponential damping (Lenis lerp ~0.09 at 60Hz)
      const factor = 1 - Math.exp(-dt * 7.8);
      currentY += (targetY - currentY) * factor;

      if (Math.abs(targetY - currentY) < 0.35) {
        currentY = targetY;
        window.scrollTo(0, currentY);
        rafId = null;
        return;
      }

      window.scrollTo(0, currentY);
      rafId = requestAnimationFrame(tick);
    }

    function startTick() {
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    window.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || document.body.style.overflow === "hidden") return;
        e.preventDefault();
        const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
        targetY = clamp(targetY + delta * 1.05);
        startTick();
      },
      { passive: false }
    );

    // Sync if user drags scrollbar or uses keyboard
    window.addEventListener(
      "scroll",
      () => {
        if (!rafId) {
          currentY = window.scrollY;
          targetY = window.scrollY;
        }
      },
      { passive: true }
    );

    window.addEventListener("resize", () => {
      targetY = clamp(targetY);
      currentY = clamp(currentY);
    });

    // Smooth anchor navigation (#works, #about, #services, #contact)
    document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener("click", (e) => {
        const href = anchor.getAttribute("href");
        if (!href || href === "#") return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        const rect = target.getBoundingClientRect();
        targetY = clamp(window.scrollY + rect.top);
        startTick();
      });
    });
  }

  initSmoothScroll();
})();
