(function () {
  const site = window.PORTFOLIO_SITE || null;
  const projects = window.PORTFOLIO_PROJECTS || [];
  const archive = window.PORTFOLIO_ARCHIVE || [];
  const mediaVariants = window.PORTFOLIO_MEDIA_VARIANTS || {};
  const page = document.body.dataset.page;
  let revealObserver = null;

  function srcsetAttrs(src, sizes) {
    const list = mediaVariants[src];
    if (!Array.isArray(list) || !list.length) return "";
    const set = list.map((v) => `${v.src} ${v.w}w`).join(", ");
    return ` srcset="${set}" sizes="${sizes}"`;
  }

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

  function renderCard(p, ratioClass, forceRatio = false) {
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
      const cardSizes = "(max-width: 809px) 100vw, (max-width: 1439px) 50vw, 33vw";
      mediaHtml = `
        <img src="${p.heroImage}"${srcsetAttrs(p.heroImage, cardSizes)} alt="${p.title}" class="img-primary" loading="lazy" decoding="async" ${posStyle} />
        ${p.hoverImage && p.hoverImage !== p.heroImage ? `<img src="${p.hoverImage}"${srcsetAttrs(p.hoverImage, cardSizes)} alt="${p.title} hover" class="img-secondary" loading="lazy" decoding="async" ${posStyle} />` : ""}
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

    const cardRatio = forceRatio ? ratioClass : (p.heroRatio ? `ratio-${p.heroRatio}` : ratioClass);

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

      const aboutPortraitWrap = document.querySelector(".about-portrait");
      if (aboutPortraitWrap && site.aboutPortrait) {
        const pos = site.aboutPortraitPosition || "50% 28%";
        const depthSrc = site.aboutParallaxDepthMap || "";
        const allowAuto = site.aboutAutoParallax !== false;
        const scrollShift = typeof site.aboutScrollParallax === "number" ? site.aboutScrollParallax : 64;
        const useAboutParallax = allowAuto && Boolean(depthSrc) && window.location.protocol !== "file:";
        const apCfg = Object.assign(
          {
            renderer: "auto",
            strength: 0.022,
            smoothing: 750,
            trigger: "auto",
            triggerTarget: "self",
            idle: "sway",
            multiplierX: 0.7,
            multiplierY: 0.6,
            focusDepth: 0.4,
            zoom: "auto",
            focusBlur: 0.1,
            focusBlurOn: "hover"
          },
          site.aboutParallax || {}
        );
        const mediaHtml = useAboutParallax
          ? `<img-auto-parallax src="${escapeHtml(site.aboutPortrait)}" src-depth="${escapeHtml(depthSrc)}" alt="${escapeHtml(site.aboutName || "Portrait")}" style="object-position: ${escapeHtml(pos)};" renderer="${escapeHtml(apCfg.renderer)}" strength="${escapeHtml(apCfg.strength)}" smoothing="${escapeHtml(apCfg.smoothing)}" trigger="${escapeHtml(apCfg.trigger)}" trigger-target="${escapeHtml(apCfg.triggerTarget)}" idle="${escapeHtml(apCfg.idle)}" multiplier="${escapeHtml(apCfg.multiplierX)} ${escapeHtml(apCfg.multiplierY)}" focus-depth="${escapeHtml(apCfg.focusDepth)}" zoom="${escapeHtml(apCfg.zoom)}" focus-blur="${escapeHtml(apCfg.focusBlur)}" focus-blur-on="${escapeHtml(apCfg.focusBlurOn)}"></img-auto-parallax>`
          : `<img src="${escapeHtml(site.aboutPortrait)}"${srcsetAttrs(site.aboutPortrait, "(max-width: 809px) 100vw, 46vw")} alt="${escapeHtml(site.aboutName || "Portrait")}" loading="lazy" decoding="async" style="object-position: ${escapeHtml(pos)};" />`;

        const trackBuffer = scrollShift > 0 ? scrollShift + 8 : 0;
        aboutPortraitWrap.innerHTML = `<div class="about-parallax-track" style="top:-${trackBuffer}px;bottom:-${trackBuffer}px;">${mediaHtml}</div>`;

        if (useAboutParallax) {
          const loader = document.createElement("script");
          loader.type = "module";
          loader.src = "./assets/vendor/parallax/define.mjs";
          document.head.appendChild(loader);
        }
      }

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
              ${renderCard(heroFive[1], "ratio-square", true)}
              ${renderCard(heroFive[2], "ratio-square", true)}
            </div>`;
          } else {
            html += `<div class="works-grid-filtered">
              ${heroFive.map((p, i) => renderCard(p, "ratio-square", i > 0)).join("")}
            </div>`;
          }
          if (heroFive.length > 3) {
            html += `<div class="works-row-2">
              ${heroFive.slice(3, 5).map((p) => renderCard(p, "ratio-square", true)).join("")}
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
            ${responsiveSix.map((p) => renderCard(p, "ratio-square", true)).join("")}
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
        ${list.map((p) => renderCard(p, "ratio-square", true)).join("")}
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

    const allWorksBtn = document.getElementById("works-all-btn");
    if (allWorksBtn) {
      allWorksBtn.textContent = `ALL WORKS (${String(projects.length).padStart(2, "0")}) ↗`;
    }
  }

  // =========================================
  // ALL WORKS PAGE LOGIC (works.html — ALL CMS projects)
  // =========================================
  if (page === "works") {
    if (site) {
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
    }

    const container = document.getElementById("works-all-container");
    const countEl = document.getElementById("works-count");
    const filterBtns = document.querySelectorAll(".filter-btn");

    function matchesFilterAll(item, filter) {
      if (filter === "all") return true;
      if (Array.isArray(item.filters)) return item.filters.includes(filter);
      return item.filter === filter;
    }

    function renderAllWorks(filter) {
      if (!container) return;
      const projectMatches = projects.filter((p) => matchesFilterAll(p, filter));
      const archiveMatches = filter === "all" ? [] : archive.filter((a) => matchesFilterAll(a, filter));
      const list = [...projectMatches, ...archiveMatches];

      if (countEl) {
        countEl.textContent = `${String(list.length).padStart(2, "0")} WORKS`;
      }

      container.innerHTML = `<div class="works-grid-all">
        ${list.map((p) => renderCard(p, "ratio-square", true)).join("")}
      </div>`;
      observeReveals();
    }

    function applyWorksFilter(filter) {
      filterBtns.forEach((btn) => {
        const active = btn.dataset.filter === filter;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      renderAllWorks(filter);
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => applyWorksFilter(btn.dataset.filter));
    });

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

    const initialFilter = new URLSearchParams(window.location.search).get("filter") || "all";
    applyWorksFilter(initialFilter);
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

      const projectTags = Array.isArray(current.filters) && current.filters.length
        ? current.filters.map((t) => String(t || "").trim()).filter(Boolean)
        : String(current.category || "")
            .split("·")
            .map((t) => t.trim())
            .filter(Boolean);

      const tagsListHtml = projectTags.length
        ? `<div class="project-tags-list">${projectTags
            .map((tag) => `<span class="project-tag">${escapeHtml(tag)}</span>`)
            .join("")}</div>`
        : "";

      const paras = (current.about || []).map((t) => `<p>${t}</p>`).join("");
      const cta = current.url
        ? `<div style="margin-top: 8px;"><a href="${current.url}" target="_blank" rel="noopener noreferrer" class="rect-btn rect-btn--dark">${current.urlLabel || "Open Live Link ↗"}</a></div>`
        : "";
      const aboutHtml = `<div class="project-about-head"><span class="mono-label">About</span>${tagsListHtml}</div>${paras}${cta}`;

      const useAutoParallax =
        current.autoParallax === true ||
        (current.id === "music-cover" && current.autoParallax !== false);

      const parallaxCfg = Object.assign(
        {
          renderer: "auto",
          model: "depth-anything",
          resolution: 518,
          strength: 0.02,
          smoothing: 650,
          trigger: "auto",
          triggerTarget: "self",
          idle: "sway",
          multiplierX: 0.7,
          multiplierY: 0.7,
          focusDepth: 0.5,
          zoom: "auto",
          focusBlur: 0.15,
          focusBlurOn: "hover"
        },
        current.parallax || {}
      );

      const depthMaps =
        current.parallaxDepthMaps && typeof current.parallaxDepthMaps === "object"
          ? current.parallaxDepthMaps
          : {};

      let mountedLocalParallax = false;

      function renderParallaxImg(src, alt, extraClass = "", extraStyle = "") {
        const depthSrc = depthMaps[src];
        const clsAttr = extraClass ? ` class="${extraClass}"` : "";
        const styleAttr = extraStyle ? ` style="${extraStyle}"` : "";
        // Only activate 3D parallax when a local precompiled depth PNG exists (0 MB AI download, 100% DSGVO)
        if (!depthSrc) {
          return `<img src="${src}"${srcsetAttrs(src, "(max-width: 809px) 100vw, (max-width: 1439px) 50vw, 33vw")} alt="${escapeHtml(alt)}"${clsAttr}${styleAttr} loading="lazy" decoding="async" />`;
        }
        mountedLocalParallax = true;
        const mult = `${parallaxCfg.multiplierX} ${parallaxCfg.multiplierY}`;
        return `<img-auto-parallax src="${src}" src-depth="${escapeHtml(depthSrc)}" alt="${escapeHtml(alt)}"${clsAttr}${styleAttr} renderer="${escapeHtml(parallaxCfg.renderer)}" strength="${escapeHtml(parallaxCfg.strength)}" smoothing="${escapeHtml(parallaxCfg.smoothing)}" trigger="${escapeHtml(parallaxCfg.trigger)}" trigger-target="${escapeHtml(parallaxCfg.triggerTarget)}" idle="${escapeHtml(parallaxCfg.idle)}" multiplier="${escapeHtml(mult)}" focus-depth="${escapeHtml(parallaxCfg.focusDepth)}" zoom="${escapeHtml(parallaxCfg.zoom)}" focus-blur="${escapeHtml(parallaxCfg.focusBlur)}" focus-blur-on="${escapeHtml(parallaxCfg.focusBlurOn)}"></img-auto-parallax>`;
      }

      // Helper to render the hero image (supports detailRatio + local 3D Auto-Parallax)
      function renderHeroImageHtml(src, pos) {
        if (useAutoParallax && depthMaps[src]) {
          return `
            <div class="parallax-hero-stage">
              ${renderParallaxImg(src, current.title, "", `object-position: ${pos};`)}
            </div>
          `;
        }
        return `<img src="${src}"${srcsetAttrs(src, "100vw")} alt="${escapeHtml(current.title)}" decoding="async" style="object-position: ${pos};" />`;
      }

      function applyOriginalHeroAspect(src) {
        if (!useAutoParallax || !depthMaps[src] || current.detailRatio !== "original") return;
        const probe = new Image();
        probe.onload = () => {
          const hp = heroEl?.querySelector("img-auto-parallax");
          if (!hp || !probe.naturalWidth || !probe.naturalHeight) return;
          hp.style.aspectRatio = `${probe.naturalWidth} / ${probe.naturalHeight}`;
          hp.classList.toggle("is-landscape", probe.naturalWidth >= probe.naturalHeight);
        };
        probe.src = src;
      }

      // Full-bleed hero media (if both detailHeroImage + localVideo exist, show hero image ABOVE video & About)
      if (heroEl) {
        const explicitDetailSrc = (current.detailHeroImage || "").trim();
        const detailSrc = explicitDetailSrc || current.heroImage;
        const detailPos = current.detailObjectPosition || current.objectPosition || "center center";

        if (current.localVideo && current.isVerticalVideo) {
          heroEl.classList.add("project-hero-media--vertical");
          if (current.detailRatio) heroEl.classList.add(`ratio-${current.detailRatio}`);
          const topImgBlock = explicitDetailSrc
            ? `<div class="project-hero-image-wrap">${renderHeroImageHtml(explicitDetailSrc, detailPos)}</div>`
            : "";
          heroEl.innerHTML = `
            ${topImgBlock}
            <div class="project-vertical-split">
              <div class="project-vertical-player">
                <video src="${current.localVideo}" poster="${detailSrc || ""}" autoplay muted loop playsinline controls></video>
              </div>
              <div class="project-vertical-about">
                ${aboutHtml}
              </div>
            </div>
          `;
          if (explicitDetailSrc) applyOriginalHeroAspect(explicitDetailSrc);
          const aboutBand = document.querySelector(".project-about-band");
          if (aboutBand) aboutBand.style.display = "none";
        } else if (current.localVideo) {
          if (current.detailRatio) heroEl.classList.add(`ratio-${current.detailRatio}`);
          const topImgBlock = explicitDetailSrc
            ? `<div class="project-hero-image-wrap">${renderHeroImageHtml(explicitDetailSrc, detailPos)}</div>`
            : "";
          heroEl.innerHTML = `
            ${topImgBlock}
            <div class="project-hero-video">
              <video src="${current.localVideo}" poster="${detailSrc || ""}" autoplay muted loop playsinline controls></video>
            </div>
          `;
          if (explicitDetailSrc) {
            heroEl.classList.add("project-hero-media--stacked");
            applyOriginalHeroAspect(explicitDetailSrc);
          }
          if (aboutCol) aboutCol.innerHTML = aboutHtml;
        } else if (detailSrc) {
          if (current.detailRatio) heroEl.classList.add(`ratio-${current.detailRatio}`);
          if (useAutoParallax && depthMaps[detailSrc]) {
            heroEl.classList.add("project-hero-media--parallax");
          }
          heroEl.innerHTML = renderHeroImageHtml(detailSrc, detailPos);
          applyOriginalHeroAspect(detailSrc);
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
                original: "gallery-original",
                landscape: "gallery-landscape",
                square: "gallery-square"
              };
              const cls = clsMap[fmt] || "";
              if (useAutoParallax) {
                return renderParallaxImg(src, `${current.title} Bild ${i + 1}`, cls);
              }
              return `<img src="${src}"${srcsetAttrs(src, "(max-width: 809px) 100vw, (max-width: 1439px) 50vw, 33vw")} alt="${current.title} Bild ${i + 1}" class="${cls}" loading="lazy" decoding="async" />`;
            })
            .join("");
        } else {
          galleryEl.style.display = "none";
        }
      }

      // Load self-hosted img-auto-parallax runtime ONLY if precompiled local depth maps were mounted (0 external requests)
      if (mountedLocalParallax && window.location.protocol !== "file:") {
        const loader = document.createElement("script");
        loader.type = "module";
        loader.src = "./assets/vendor/parallax/define.mjs";
        document.head.appendChild(loader);
      }

      // Embedded Instagram Posts (Zero Download, 2-Click DSGVO Consent)
      const embedsEl = document.getElementById("project-embeds-band");
      const rawEmbeds = Array.isArray(current.instagramEmbeds)
        ? current.instagramEmbeds.map((u) => String(u || "").trim()).filter(Boolean)
        : [];

      if (embedsEl && rawEmbeds.length) {
        function toInstagramPermalink(rawUrl) {
          const m = rawUrl.match(/instagram\.com\/(?:[^/]+\/)?(p|reel|tv)\/([A-Za-z0-9_-]+)/i);
          if (!m) return null;
          return `https://www.instagram.com/${m[1].toLowerCase()}/${m[2]}/`;
        }

        const embedPermalinks = rawEmbeds.map(toInstagramPermalink).filter(Boolean);
        if (embedPermalinks.length) {
          embedsEl.hidden = false;
          embedsEl.innerHTML = `
            <div class="embeds-header">
              <span class="mono-label">INSTAGRAM ARCHIVE · ${String(embedPermalinks.length).padStart(2, "0")} BEITRÄGE</span>
              <span class="mono-label">${escapeHtml(current.embedsCredit || "EXTERNER INHALT (INSTAGRAM)")}</span>
            </div>
            <div class="embeds-consent-box" id="embeds-consent-box">
              <p class="embeds-consent-text">
                Hier sind ${embedPermalinks.length} Original-Beiträge von Instagram eingebettet. Beim Laden wird eine Verbindung zu Instagram (Meta) hergestellt.
              </p>
              <button type="button" class="rect-btn rect-btn--dark" id="btn-load-embeds">Instagram-Beiträge laden</button>
            </div>
            <div class="embeds-grid" id="embeds-grid" hidden></div>
          `;

          document.getElementById("btn-load-embeds")?.addEventListener("click", () => {
            const box = document.getElementById("embeds-consent-box");
            const grid = document.getElementById("embeds-grid");
            if (!grid) return;
            grid.innerHTML = embedPermalinks
              .map(
                (permalink) => `
                <div class="embed-card">
                  <blockquote
                    class="instagram-media"
                    data-instgrm-permalink="${permalink}"
                    data-instgrm-version="14"
                  >
                    <a href="${permalink}" target="_blank" rel="noopener noreferrer">Auf Instagram ansehen ↗</a>
                  </blockquote>
                </div>
              `
              )
              .join("");
            if (box) box.hidden = true;
            grid.hidden = false;

            if (window.instgrm && window.instgrm.Embeds) {
              window.instgrm.Embeds.process();
            } else {
              const s = document.createElement("script");
              s.async = true;
              s.src = "https://www.instagram.com/embed.js";
              s.onload = () => {
                if (window.instgrm && window.instgrm.Embeds) {
                  window.instgrm.Embeds.process();
                }
              };
              document.body.appendChild(s);
            }
          });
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
      if (typeof window.__updateAboutScrollParallax === "function") {
        window.__updateAboutScrollParallax();
      }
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

  // =========================================
  // FRAMER 8-LAYER PROGRESSIVE BOTTOM BLUR (Desktop >= 1200px)
  // =========================================
  function initProgressiveBottomBlur() {
    if (document.querySelector(".progressive-bottom-blur")) return;
    const blur = document.createElement("div");
    blur.className = "progressive-bottom-blur";
    blur.setAttribute("aria-hidden", "true");
    blur.innerHTML = "<span></span>".repeat(8);
    document.body.appendChild(blur);
  }

  // =========================================
  // FRAMER ABOUT VERTICAL SCROLL-PARALLAX
  // Moves the slightly oversized portrait inside its fixed-height window as you scroll.
  // =========================================
  function initAboutScrollParallax() {
    const portrait = document.querySelector(".about-portrait");
    const track = portrait?.querySelector(".about-parallax-track");
    if (!portrait || !track) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const maxShift =
      site && typeof site.aboutScrollParallax === "number" ? site.aboutScrollParallax : 64;
    if (maxShift <= 0) {
      track.style.top = "0px";
      track.style.bottom = "0px";
      track.style.transform = "translate3d(0px, 0px, 0px)";
      return;
    }

    track.style.top = `-${maxShift + 8}px`;
    track.style.bottom = `-${maxShift + 8}px`;

    let ticking = false;

    function update() {
      ticking = false;
      const rect = portrait.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      if (rect.bottom < -200 || rect.top > vh + 200) return;
      // Normalized progress: 0 when entering bottom, 1 when leaving top
      const progress = (vh - rect.top) / (vh + rect.height);
      const clamped = Math.max(0, Math.min(1, progress));
      const y = (clamped - 0.5) * 2 * maxShift;
      track.style.transform = `translate3d(0px, ${y.toFixed(2)}px, 0px)`;
    }

    function requestUpdate() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    window.__updateAboutScrollParallax = update;
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate, { passive: true });
    update();
  }

  initAboutScrollParallax();
  initProgressiveBottomBlur();
  initSmoothScroll();
})();
