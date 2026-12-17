(function () {
  const projects = window.PORTFOLIO_PROJECTS || [];
  const archive = window.PORTFOLIO_ARCHIVE || [];
  const page = document.body.dataset.page;
  let revealObserver = null;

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
    const mediaHtml = p.localVideo
      ? `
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
      `
      : `
        <img src="${p.heroImage}" alt="${p.title}" class="img-primary" loading="lazy" ${posStyle} />
        ${p.hoverImage && p.hoverImage !== p.heroImage ? `<img src="${p.hoverImage}" alt="${p.title} hover" class="img-secondary" loading="lazy" ${posStyle} />` : ""}
      `;

    return `
      <a href="project.html?id=${encodeURIComponent(p.id)}" class="project-card" data-reveal>
        <div class="project-media ${ratioClass}">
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
  // HOME PAGE LOGIC
  // =========================================
  if (page === "home") {
    const container = document.getElementById("works-container");
    const countEl = document.getElementById("works-count");
    const filterBtns = document.querySelectorAll(".filter-btn");

    function renderWorks(filter) {
      const list = filter === "all" ? projects : projects.filter((p) => p.filter === filter);

      if (countEl) {
        countEl.textContent = `${String(list.length).padStart(2, "0")} WORKS`;
      }

      if (!container) return;

      // Always 2 square tiles per row (1:1)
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

      // Full-bleed hero media
      if (heroEl) {
        const detailSrc = current.detailHeroImage || current.heroImage;
        const detailPos = current.detailObjectPosition || current.objectPosition || "center center";
        if (current.localVideo) {
          heroEl.innerHTML = `
            <div class="project-hero-video">
              <video src="${current.localVideo}" poster="${detailSrc || ""}" controls autoplay playsinline></video>
            </div>
          `;
        } else if (detailSrc) {
          heroEl.innerHTML = `<img src="${detailSrc}" alt="${current.title}" style="object-position: ${detailPos};" />`;
        } else {
          heroEl.style.display = "none";
        }
      }

      // 50%-offset About paragraphs + optional Live CTA
      if (aboutCol) {
        const paras = (current.about || []).map((t) => `<p>${t}</p>`).join("");
        const cta = current.url
          ? `<div style="margin-top: 8px;"><a href="${current.url}" target="_blank" rel="noopener noreferrer" class="rect-btn rect-btn--dark">${current.urlLabel || "Open Live Link ↗"}</a></div>`
          : "";
        aboutCol.innerHTML = `
          <span class="mono-label">About</span>
          ${paras}
          ${cta}
        `;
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
              const cls = fmt === "wide" ? "gallery-wide" : fmt === "portrait" ? "gallery-portrait" : "";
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
