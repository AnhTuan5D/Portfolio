(function () {
  const site = window.PORTFOLIO_SITE || null;
  const projects = window.PORTFOLIO_PROJECTS || [];
  const archive = window.PORTFOLIO_ARCHIVE || [];
  const mediaVariants = window.PORTFOLIO_MEDIA_VARIANTS || {};
  const page = document.body.dataset.page;
  let revealObserver = null;
  let videoObserver = null;
  let parallaxObserver = null;
  let parallaxRuntimeLoaded = false;
  let gateUnlocked = !document.getElementById("password-gate") || sessionStorage.getItem("atd_portfolio_unlocked") === "1";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const canHoverFine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Shared intra-IIFE state & callbacks (no window.__* pollution)
  let homeCurrentFilter = "preview";
  let heroIntroLandingY = 0;
  let updateHeroAndAtd = null;
  let remeasureHeroAndAtd = null;
  let refreshNudgeParallax = null;
  let updateScrollCueAndProgress = null;
  let closeDesktopMenuRef = null;
  let triggerFooterReveal = null;
  let smoothScrollTicking = false;
  const scrollParallaxUpdates = [];

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(u) {
    const s = String(u == null ? "" : u).trim();
    return /^(https?:\/\/|mailto:|#|\/(?!\/)|\.\.?\/)/i.test(s) || (/^[^:\s]*([/?#]|$)/.test(s) && s !== "" && !s.startsWith("//")) ? s : "#";
  }

  function srcsetValue(src, allowSolo2400 = false) {
    const list = mediaVariants[src];
    if (!Array.isArray(list) || !list.length) return "";
    const filtered = allowSolo2400
      ? list
      : list.filter((v) => !/-2400w\./.test(String(v.src || "")));
    if (!filtered.length) return "";
    return filtered.map((v) => `${v.src} ${v.w}w`).join(", ");
  }

  function srcsetAttrs(src, sizes, allowSolo2400 = false) {
    const set = srcsetValue(src, allowSolo2400);
    if (!set) return "";
    return ` srcset="${escapeHtml(set)}" sizes="${escapeHtml(sizes)}"`;
  }

  function matchesFilter(item, filter) {
    if (filter === "all" || filter === "preview") return true;
    if (Array.isArray(item.filters)) return item.filters.includes(filter);
    return item.filter === filter;
  }

  function renderFilterButtons() {
    const filterGroup = document.querySelector(".filter-group");
    if (!filterGroup || !site || !Array.isArray(site.filters) || !site.filters.length) return;
    filterGroup.innerHTML = [
      `<button class="filter-btn" type="button" data-filter="all" role="tab" aria-selected="false">ALL WORKS</button>`,
      ...site.filters.map(
        (f) =>
          `<button class="filter-btn" type="button" data-filter="${escapeHtml(f)}" role="tab" aria-selected="false">${escapeHtml(f).toUpperCase()}</button>`
      )
    ].join("");
  }

  function ensureParallaxRuntime() {
    if (parallaxRuntimeLoaded || window.location.protocol === "file:") return;
    parallaxRuntimeLoaded = true;
    const loader = document.createElement("script");
    loader.type = "module";
    loader.src = "./assets/vendor/parallax/define.mjs";
    document.head.appendChild(loader);
  }

  function observeLazyParallax() {
    if (parallaxObserver) parallaxObserver.disconnect();
    const placeholders = document.querySelectorAll("img[data-parallax-src]");
    if (!placeholders.length) return;
    parallaxObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const img = entry.target;
          parallaxObserver.unobserve(img);
          ensureParallaxRuntime();
          const el = document.createElement("img-auto-parallax");
          el.setAttribute("src", img.dataset.parallaxSrc || img.getAttribute("src") || "");
          el.setAttribute("src-depth", img.dataset.parallaxDepth || "");
          el.setAttribute("alt", img.getAttribute("alt") || "");
          if (img.dataset.parallaxClass) el.className = img.dataset.parallaxClass;
          if (img.dataset.parallaxStyle) el.setAttribute("style", img.dataset.parallaxStyle);
          const cfgAttrs = [
            "renderer", "strength", "smoothing", "trigger", "trigger-target",
            "idle", "multiplier", "focus-depth", "zoom", "focus-blur", "focus-blur-on"
          ];
          cfgAttrs.forEach((attr) => {
            const camel = "p" + attr.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
            if (img.dataset[camel] !== undefined) el.setAttribute(attr, img.dataset[camel]);
          });
          img.replaceWith(el);
        });
      },
      { rootMargin: "320px 0px" }
    );
    placeholders.forEach((el) => parallaxObserver.observe(el));
  }

  function enforceSilentVideo(vid) {
    if (!vid) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.volume = 0;
    vid.removeAttribute("controls");
    if (!vid.dataset.silentLock) {
      vid.dataset.silentLock = "1";
      vid.addEventListener("volumechange", () => {
        if (!vid.muted || vid.volume !== 0) {
          vid.muted = true;
          vid.volume = 0;
        }
      });
    }
  }

  function startLazyVideo(vid) {
    enforceSilentVideo(vid);
    if (!vid.getAttribute("src") && vid.dataset.src) {
      vid.src = vid.dataset.src;
      vid.load();
    }
    const tryPlay = () => {
      enforceSilentVideo(vid);
      vid.play().catch(() => {});
    };
    if (vid.readyState >= 2) {
      tryPlay();
    } else {
      vid.addEventListener("canplay", tryPlay, { once: true });
      tryPlay();
    }
  }

  function observeLazyVideos() {
    if (videoObserver) videoObserver.disconnect();
    // Lock all videos silent (no audio/unmute option anywhere)
    document.querySelectorAll("video").forEach(enforceSilentVideo);

    const vids = document.querySelectorAll("video.lazy-card-video");
    if (!vids.length) return;
    videoObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const vid = entry.target;
          if (entry.isIntersecting && gateUnlocked) {
            startLazyVideo(vid);
          } else {
            if (!vid.paused) vid.pause();
          }
        });
      },
      { rootMargin: "220px 0px", threshold: 0.01 }
    );
    const vh = window.innerHeight || document.documentElement.clientHeight || 900;
    vids.forEach((v) => {
      enforceSilentVideo(v);
      videoObserver.observe(v);
      // Immediately start videos already near/in the viewport after filter swaps
      if (gateUnlocked) {
        const rect = v.getBoundingClientRect();
        if (rect.top < vh + 220 && rect.bottom > -220) {
          startLazyVideo(v);
        }
      }
    });
  }

  function bindLazyHoverImages(root = document) {
    if (!canHoverFine) return;
    root.querySelectorAll(".project-card").forEach((card) => {
      if (card.dataset.hoverBound) return;
      const sec = card.querySelector("img.img-secondary[data-src]");
      if (!sec) return;
      card.dataset.hoverBound = "1";
      const hydrate = () => {
        if (!sec.getAttribute("src") && sec.dataset.src) {
          if (sec.dataset.srcset) sec.setAttribute("srcset", sec.dataset.srcset);
          if (sec.dataset.sizes) sec.setAttribute("sizes", sec.dataset.sizes);
          sec.setAttribute("src", sec.dataset.src);
          sec.removeAttribute("data-src");
        }
      };
      card.addEventListener("pointerenter", hydrate, { once: true, passive: true });
      card.addEventListener("focusin", hydrate, { once: true, passive: true });
    });
  }

  // Hydrate shared branding & footer from CMS site config
  if (site) {
    document.querySelectorAll(".wordmark").forEach((el) => {
      if (site.wordmark && !el.querySelector("#hero-atd-svg")) el.textContent = site.wordmark;
    });
    const footerCopy = document.getElementById("footer-copyright");
    if (footerCopy && site.footerCopyright) footerCopy.textContent = site.footerCopyright;
  }

  // Hover dropdown under top-nav WORKS listing only the category filters
  function initNavWorksDropdown() {
    const worksLink = document.querySelector('.nav-center a[href="works.html"]');
    if (!worksLink || worksLink.parentElement?.classList.contains("nav-works-wrap")) return;

    const filters =
      site && Array.isArray(site.filters) && site.filters.length
        ? site.filters
        : ["Video", "Foto", "Marketing", "AI Automatisierung"];

    const wrap = document.createElement("div");
    wrap.className = "nav-works-wrap";
    worksLink.parentNode.insertBefore(wrap, worksLink);
    wrap.appendChild(worksLink);

    const dd = document.createElement("div");
    dd.className = "nav-works-dropdown";
    dd.setAttribute("role", "menu");
    dd.setAttribute("aria-label", "Kategorien");
    dd.innerHTML = filters
      .map(
        (f) =>
          `<a href="works.html?filter=${encodeURIComponent(f)}" class="nav-works-dd-item" role="menuitem">${escapeHtml(String(f).toUpperCase())}</a>`
      )
      .join("");
    wrap.appendChild(dd);
  }
  initNavWorksDropdown();

  function observeReveals() {
    if (revealObserver) revealObserver.disconnect();
    revealObserver = new IntersectionObserver(
      (entries) => {
        let batchIdx = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = Math.min(batchIdx * 70, 280);
            if (delay > 0) entry.target.style.transitionDelay = `${delay}ms`;
            entry.target.classList.add("is-visible");
            batchIdx += 1;
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => revealObserver.observe(el));
  }

  function renderCard(p, ratioClass, forceRatio = false, opts = {}) {
    const posStyle = p.objectPosition ? `style="object-position: ${escapeHtml(p.objectPosition)};"` : "";
    const isPriority = Boolean(opts.priority);
    const isEager = isPriority || Boolean(opts.eager);
    const useNudge = opts.nudge !== false;
    const cardSizes = opts.sizes || "(max-width: 809px) 100vw, (max-width: 1199px) 50vw, 33vw";
    const safeTitle = escapeHtml(p.title);
    let mediaHtml = "";
    let badgeHtml = "";
    let hasVisual = false;

    if (p.localVideo) {
      hasVisual = true;
      mediaHtml = `
        <video
          class="lazy-card-video"
          data-src="${escapeHtml(p.localVideo)}"
          poster="${escapeHtml(p.heroImage)}"
          muted
          loop
          playsinline
          preload="none"
        ></video>
      `;
      badgeHtml = p.badge ? `<span class="media-badge">${escapeHtml(p.badge)}</span>` : "";
    } else if (p.heroImage) {
      hasVisual = true;
      const loadingAttr = isEager ? 'loading="eager"' : 'loading="lazy"';
      const priorityAttr = isPriority ? ' fetchpriority="high"' : "";
      const secSrcset = canHoverFine && p.hoverImage && p.hoverImage !== p.heroImage ? srcsetValue(p.hoverImage) : "";
      mediaHtml = `
        <img src="${escapeHtml(p.heroImage)}"${srcsetAttrs(p.heroImage, cardSizes)} alt="${safeTitle}" class="img-primary" ${loadingAttr}${priorityAttr} decoding="async" ${posStyle} />
        ${
          canHoverFine && p.hoverImage && p.hoverImage !== p.heroImage
            ? `<img data-src="${escapeHtml(p.hoverImage)}"${secSrcset ? ` data-srcset="${escapeHtml(secSrcset)}" data-sizes="${escapeHtml(cardSizes)}"` : ""} alt="${safeTitle} hover" class="img-secondary" decoding="async" ${posStyle} />`
            : ""
        }
      `;
    } else {
      mediaHtml = `
        <div class="typo-tile">
          <span class="typo-tile-year">${escapeHtml(p.year || "2026")}</span>
          <span class="typo-tile-title">${safeTitle}</span>
          <span class="typo-tile-desc">${escapeHtml(p.summary || p.intro || "")}</span>
        </div>
      `;
    }

    const innerHtml =
      useNudge && hasVisual
        ? `<div class="nudge-parallax-track">${mediaHtml}</div>${badgeHtml}`
        : `${mediaHtml}${badgeHtml}`;

    const cardRatio = forceRatio ? ratioClass : (p.heroRatio ? `ratio-${escapeHtml(p.heroRatio)}` : ratioClass);

    return `
      <a href="project.html?id=${encodeURIComponent(p.id)}" class="project-card" data-reveal>
        <div class="project-media ${cardRatio}">
          ${innerHtml}
        </div>
        <div class="project-meta">
          <span class="project-title">${safeTitle}</span>
          <span class="project-category">${escapeHtml(p.category)}</span>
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
      gateUnlocked = true;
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
      const introVid = document.getElementById("hero-intro-video");
      if (introVid && introVid.dataset.src) {
        if (!introVid.getAttribute("src")) {
          introVid.src = introVid.dataset.src;
        }
        introVid.play().catch(() => {});
      }
      observeLazyVideos();
      if (remeasureHeroAndAtd) {
        requestAnimationFrame(() => remeasureHeroAndAtd());
      }
    }

    if (sessionStorage.getItem(storageKey) === "1") {
      unlock(true);
      return;
    }

    // Only load gate background video when gate is actually shown
    if (bgVideo && !bgVideo.getAttribute("src") && bgVideo.dataset.src) {
      bgVideo.src = bgVideo.dataset.src;
      bgVideo.play().catch(() => {});
      // Warm up hero-intro-video from cache once gate video has data so unlock is instant
      bgVideo.addEventListener("loadeddata", () => {
        const introVid = document.getElementById("hero-intro-video");
        if (introVid && introVid.dataset.src && !introVid.getAttribute("src")) {
          introVid.src = introVid.dataset.src;
          introVid.load();
        }
      }, { once: true });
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
      const stmtLine1 = document.getElementById("stmt-line-1");
      const stmtLine2 = document.getElementById("stmt-line-2");
      const hiSeg1 = document.getElementById("hi-seg-1");
      const hiSeg2 = document.getElementById("hi-seg-2");
      if (Array.isArray(site.heroLines) && site.heroLines.length) {
        if (stmtLine1 && stmtLine2) {
          const l1 = site.heroLines[0] || "";
          const l2 = site.heroLines.slice(1).join(" ") || "";
          stmtLine1.textContent = l1;
          stmtLine2.textContent = l2;
          if (hiSeg1) hiSeg1.textContent = l1;
          if (hiSeg2) hiSeg2.textContent = l2;
        } else if (heroEl) {
          heroEl.innerHTML = site.heroLines.map(escapeHtml).join("<br />");
        }
      }

      const heroIntroImg = document.getElementById("hero-intro-img");
      const heroIntroVideo = document.getElementById("hero-intro-video");
      if (projects.length && projects[0]) {
        const firstP = projects[0];
        const firstSrc = firstP.heroImage || "assets/images/fashion-editorial-1.jpg";
        const objPos = firstP.objectPosition || "center 22%";
        if (heroIntroImg) {
          heroIntroImg.src = firstSrc;
          const set = srcsetValue(firstSrc);
          if (set) {
            heroIntroImg.setAttribute("srcset", set);
            heroIntroImg.setAttribute("sizes", "(max-width: 1920px) 100vw, 1920px");
          }
          heroIntroImg.dataset.objPos = objPos;
        }
        if (heroIntroVideo) {
          if (firstP.localVideo) {
            heroIntroVideo.dataset.src = firstP.localVideo;
            heroIntroVideo.poster = firstSrc;
            heroIntroVideo.dataset.objPos = objPos;
          } else {
            delete heroIntroVideo.dataset.src;
            heroIntroVideo.removeAttribute("src");
            heroIntroVideo.hidden = true;
            heroIntroVideo.classList.remove("is-ready");
          }
        }
      }

      renderFilterButtons();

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
          ? `<img src="${escapeHtml(site.aboutPortrait)}"${srcsetAttrs(site.aboutPortrait, "(max-width: 809px) 100vw, 46vw")} alt="${escapeHtml(site.aboutName || "Portrait")}" loading="lazy" decoding="async" style="object-position: ${escapeHtml(pos)};" data-parallax-src="${escapeHtml(site.aboutPortrait)}" data-parallax-depth="${escapeHtml(depthSrc)}" data-parallax-style="object-position: ${escapeHtml(pos)};" data-p-renderer="${escapeHtml(apCfg.renderer)}" data-p-strength="${escapeHtml(apCfg.strength)}" data-p-smoothing="${escapeHtml(apCfg.smoothing)}" data-p-trigger="${escapeHtml(apCfg.trigger)}" data-p-trigger-target="${escapeHtml(apCfg.triggerTarget)}" data-p-idle="${escapeHtml(apCfg.idle)}" data-p-multiplier="${escapeHtml(apCfg.multiplierX)} ${escapeHtml(apCfg.multiplierY)}" data-p-focus-depth="${escapeHtml(apCfg.focusDepth)}" data-p-zoom="${escapeHtml(apCfg.zoom)}" data-p-focus-blur="${escapeHtml(apCfg.focusBlur)}" data-p-focus-blur-on="${escapeHtml(apCfg.focusBlurOn)}" />`
          : `<img src="${escapeHtml(site.aboutPortrait)}"${srcsetAttrs(site.aboutPortrait, "(max-width: 809px) 100vw, 46vw")} alt="${escapeHtml(site.aboutName || "Portrait")}" loading="lazy" decoding="async" style="object-position: ${escapeHtml(pos)};" />`;

        const trackBuffer = scrollShift > 0 ? scrollShift + 8 : 0;
        aboutPortraitWrap.innerHTML = `<div class="about-parallax-track" style="top:-${trackBuffer}px;bottom:-${trackBuffer}px;">${mediaHtml}</div>`;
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

      const servicesList = document.getElementById("services-accordion") || document.querySelector(".services-list");
      if (servicesList && Array.isArray(site.services) && site.services.length) {
        servicesList.innerHTML =
          site.services
            .map(
              (s, idx) => `
            <div class="service-item">
              <div class="hairline-separator" data-separator></div>
              <button class="service-trigger" type="button" aria-expanded="false">
                <span class="service-index">${String(idx + 1).padStart(2, "0")}</span>
                <span class="service-title">${escapeHtml(s.title)}</span>
                <span class="service-plus" aria-hidden="true"></span>
              </button>
              <div class="service-body">
                <div class="service-body-inner">
                  <div class="service-answer-mask">
                    <p>${escapeHtml(s.description)}</p>
                  </div>
                </div>
              </div>
            </div>
          `
            )
            .join("") + `<div class="hairline-separator" data-separator></div>`;
      }
    }

    const container = document.getElementById("works-container");
    const countEl = document.getElementById("works-count");
    const filterBtns = document.querySelectorAll(".filter-btn");
    const desktopMQ = window.matchMedia("(min-width: 1200px)");
    let currentFilter = "preview";

    function renderWorks(filter) {
      currentFilter = filter;
      if (!container) return;

      if (filter === "preview" || filter === "all") {
        const showAll = filter === "all";
        if (desktopMQ.matches) {
          // Desktop (>= 1200px): 5-project REC hero preview (Row 1: 1 large + 2 smaller, Row 2: 2 tiles)
          const heroFive = projects.slice(0, 5);
          const rest = showAll ? projects.slice(5) : [];
          if (countEl) {
            countEl.textContent = showAll
              ? `${String(projects.length).padStart(2, "0")} WORKS`
              : `${String(heroFive.length).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")} WORKS`;
          }
          let html = "";
          if (heroFive.length >= 3) {
            html += `<div class="works-row-3">
              ${renderCard(heroFive[0], "ratio-tall", false, { priority: true, sizes: "(max-width: 809px) 100vw, 44vw" })}
              ${renderCard(heroFive[1], "ratio-square", true, { eager: true, sizes: "(max-width: 809px) 100vw, 30vw" })}
              ${renderCard(heroFive[2], "ratio-square", true, { eager: true, sizes: "(max-width: 809px) 100vw, 30vw" })}
            </div>`;
          } else {
            html += `<div class="works-grid-filtered">
              ${heroFive.map((p, i) => renderCard(p, "ratio-square", i > 0, { priority: i === 0, eager: i < 2, sizes: "(max-width: 809px) 100vw, 50vw" })).join("")}
            </div>`;
          }
          if (heroFive.length > 3) {
            html += `<div class="works-row-2">
              ${heroFive.slice(3, 5).map((p) => renderCard(p, "ratio-square", true, { sizes: "(max-width: 809px) 100vw, 50vw" })).join("")}
            </div>`;
          }
          if (rest.length) {
            html += `<div class="works-grid-all">
              ${rest.map((p) => renderCard(p, "ratio-square", true, { sizes: "(max-width: 809px) 100vw, (max-width: 1199px) 50vw, 33vw" })).join("")}
            </div>`;
          }
          container.innerHTML = html;
        } else {
          // Tablet (810-1199px) & Mobile (<= 809px): 6-project preview (or all when ALL WORKS is active)
          const list = showAll ? projects : projects.slice(0, 6);
          if (countEl) {
            countEl.textContent = showAll
              ? `${String(projects.length).padStart(2, "0")} WORKS`
              : `${String(list.length).padStart(2, "0")} / ${String(projects.length).padStart(2, "0")} WORKS`;
          }
          container.innerHTML = `<div class="works-grid-filtered">
            ${list.map((p, i) => renderCard(p, "ratio-square", true, { priority: i === 0, eager: i < 2, sizes: "(max-width: 809px) 100vw, 50vw" })).join("")}
          </div>`;
        }
      } else {
        // Filtered category view: show matching projects only (archive stations have no subpages)
        const list = projects.filter((p) => matchesFilter(p, filter));

        if (countEl) {
          countEl.textContent = `${String(list.length).padStart(2, "0")} WORKS`;
        }

        container.innerHTML = `<div class="works-grid-filtered">
          ${list.map((p, i) => renderCard(p, "ratio-square", true, { eager: i < 2, sizes: "(max-width: 809px) 100vw, 50vw" })).join("")}
        </div>`;
      }

      observeReveals();
      observeLazyVideos();
      bindLazyHoverImages(container);
      homeCurrentFilter = filter;
      refreshNudgeParallax?.();
      remeasureHeroAndAtd?.();
    }

    function applyFilter(filter) {
      const next = filter === currentFilter ? "preview" : filter;
      filterBtns.forEach((btn) => {
        const active = next !== "preview" && btn.dataset.filter === next;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      renderWorks(next);
    }

    desktopMQ.addEventListener("change", () => {
      if (currentFilter === "preview" || currentFilter === "all") renderWorks(currentFilter);
    });

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => applyFilter(btn.dataset.filter));
    });

    // Render expandable archive accordion rows on Home
    const archiveList = document.getElementById("archive-list");
    if (archiveList) {
      archiveList.innerHTML =
        archive
          .map((item) => {
            const aboutParas = Array.isArray(item.about) ? item.about : [];
            return `
            <div class="archive-row-wrap">
              <div class="hairline-separator" data-separator></div>
              <button class="archive-row-trigger" type="button" aria-expanded="false">
                <span class="archive-year">${escapeHtml(item.year || "")}</span>
                <span class="archive-main">
                  <span class="archive-client-row">
                    <span class="archive-title">${escapeHtml(item.title || "")}</span>
                    <span class="archive-client">${escapeHtml(item.client || "")}${item.category ? ` · ${escapeHtml(item.category)}` : ""}</span>
                  </span>
                  <span class="archive-summary">${escapeHtml(item.summary || item.intro || "")}</span>
                </span>
                <span class="archive-toggle-plus" aria-hidden="true"></span>
              </button>
              <div class="archive-body">
                <div class="archive-body-inner">
                  <div class="archive-body-content">
                    ${aboutParas.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
                  </div>
                </div>
              </div>
            </div>
          `;
          })
          .join("") + `<div class="hairline-separator" data-separator></div>`;

      archiveList.addEventListener("click", (e) => {
        const trigger = e.target.closest(".archive-row-trigger");
        if (!trigger) return;
        const row = trigger.closest(".archive-row-wrap");
        if (!row) return;
        const willOpen = !row.classList.contains("is-open");
        row.classList.toggle("is-open", willOpen);
        trigger.setAttribute("aria-expanded", String(willOpen));
      });
    }

    // About MORE INFOS toggle
    const moreBtn = document.getElementById("more-infos-btn");
    const aboutExtra = document.getElementById("about-extra");
    moreBtn?.addEventListener("click", () => {
      const expanded = moreBtn.getAttribute("aria-expanded") === "true";
      moreBtn.setAttribute("aria-expanded", String(!expanded));
      moreBtn.textContent = expanded ? "MORE INFOS" : "LESS INFOS";
      if (aboutExtra) aboutExtra.hidden = expanded;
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

    renderWorks("preview");

    const allWorksBtn = document.getElementById("works-all-btn");
    if (allWorksBtn) {
      allWorksBtn.textContent = `ALL WORKS (${String(projects.length).padStart(2, "0")}) ↗`;
    }
  }

  // =========================================
  // ALL WORKS PAGE LOGIC (works.html — ALL CMS projects)
  // =========================================
  if (page === "works") {
    renderFilterButtons();

    const container = document.getElementById("works-all-container");
    const countEl = document.getElementById("works-count");
    const filterBtns = document.querySelectorAll(".filter-btn");

    function renderAllWorks(filter) {
      if (!container) return;
      const list = projects.filter((p) => matchesFilter(p, filter));

      if (countEl) {
        countEl.textContent = `${String(list.length).padStart(2, "0")} WORKS`;
      }

      container.innerHTML = `<div class="works-grid-all">
        ${list.map((p, i) => renderCard(p, "ratio-square", true, { priority: i === 0, eager: i < 3, sizes: "(max-width: 809px) 100vw, (max-width: 1199px) 50vw, 33vw" })).join("")}
      </div>`;
      observeReveals();
      observeLazyVideos();
      bindLazyHoverImages(container);
      refreshNudgeParallax?.();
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
          <div class="archive-row">
            <span class="archive-year">${escapeHtml(item.year || "")}</span>
            <span class="archive-title">${escapeHtml(item.title || "")}</span>
            <span class="archive-desc">${escapeHtml(item.summary || "")}</span>
          </div>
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
      if (current.id === "enactus-koeln") initEnactusCase(current);

      const introEl = document.getElementById("project-intro");
      const titleEl = document.getElementById("meta-title");
      const catEl = document.getElementById("meta-category");
      const yearEl = document.getElementById("meta-year");
      const clientEl = document.getElementById("meta-client");
      const heroEl = document.getElementById("project-hero-media");
      const statsCol = document.getElementById("project-stats-col");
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

      const paras = (Array.isArray(current.about) ? current.about : []).map((t) => `<p>${escapeHtml(t)}</p>`).join("");
      const ctaButtons = [];
      if (current.url) {
        ctaButtons.push(`<a href="${escapeHtml(safeUrl(current.url))}" target="_blank" rel="noopener noreferrer" class="rect-btn rect-btn--dark">${escapeHtml(current.urlLabel || "Open Live Link ↗")}</a>`);
      }
      if (current.secondaryUrl) {
        ctaButtons.push(`<a href="${escapeHtml(safeUrl(current.secondaryUrl))}" target="_blank" rel="noopener noreferrer" class="rect-btn rect-btn--dark">${escapeHtml(current.secondaryUrlLabel || "Link")}</a>`);
      }
      const cta = ctaButtons.length
        ? `<div class="project-cta-group">${ctaButtons.join("")}</div>`
        : "";
      const aboutHtml = `<div class="project-about-head"><span class="mono-label">About</span>${tagsListHtml}</div>${paras}${cta}`;

      if (statsCol && Array.isArray(current.stats) && current.stats.length) {
        statsCol.hidden = false;
        statsCol.innerHTML = `<span class="mono-label">Results · 30 Tage</span><div class="project-stats-row">${current.stats
          .map((st) => {
            const src = typeof st === "string" ? st : st.src;
            const alt = typeof st === "string" ? `${current.title} Statistik` : st.alt || `${current.title} Statistik`;
            return `<img class="project-stat-icon" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />`;
          })
          .join("")}</div>`;
      }

      const useAutoParallax =
        current.autoParallax === true ||
        (current.id === "music-cover" && current.autoParallax !== false);

      const parallaxCfg = Object.assign(
        {
          renderer: "auto",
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

      function renderParallaxImg(src, alt, extraClass = "", extraStyle = "", lazyMount = true) {
        const depthSrc = depthMaps[src];
        const safeSrc = escapeHtml(src);
        const clsAttr = extraClass ? ` class="${escapeHtml(extraClass)}"` : "";
        const styleAttr = extraStyle ? ` style="${escapeHtml(extraStyle)}"` : "";
        const gallerySizes = extraClass === "gallery-wide"
          ? "(max-width: 809px) 100vw, (max-width: 1439px) 100vw, 67vw"
          : "(max-width: 809px) 100vw, (max-width: 1439px) 50vw, 33vw";
        // Only activate 3D parallax when a local precompiled depth PNG exists (0 MB AI download, 100% DSGVO)
        if (!depthSrc) {
          return `<img src="${safeSrc}"${srcsetAttrs(src, gallerySizes)} alt="${escapeHtml(alt)}"${clsAttr}${styleAttr} loading="lazy" decoding="async" />`;
        }
        const mult = `${parallaxCfg.multiplierX} ${parallaxCfg.multiplierY}`;
        if (lazyMount && window.location.protocol !== "file:") {
          return `<img src="${safeSrc}"${srcsetAttrs(src, gallerySizes)} alt="${escapeHtml(alt)}"${clsAttr}${styleAttr} loading="lazy" decoding="async" data-parallax-src="${safeSrc}" data-parallax-depth="${escapeHtml(depthSrc)}" data-parallax-class="${escapeHtml(extraClass)}" data-parallax-style="${escapeHtml(extraStyle)}" data-p-renderer="${escapeHtml(parallaxCfg.renderer)}" data-p-strength="${escapeHtml(parallaxCfg.strength)}" data-p-smoothing="${escapeHtml(parallaxCfg.smoothing)}" data-p-trigger="${escapeHtml(parallaxCfg.trigger)}" data-p-trigger-target="${escapeHtml(parallaxCfg.triggerTarget)}" data-p-idle="${escapeHtml(parallaxCfg.idle)}" data-p-multiplier="${escapeHtml(mult)}" data-p-focus-depth="${escapeHtml(parallaxCfg.focusDepth)}" data-p-zoom="${escapeHtml(parallaxCfg.zoom)}" data-p-focus-blur="${escapeHtml(parallaxCfg.focusBlur)}" data-p-focus-blur-on="${escapeHtml(parallaxCfg.focusBlurOn)}" />`;
        }
        mountedLocalParallax = true;
        return `<img-auto-parallax src="${safeSrc}" src-depth="${escapeHtml(depthSrc)}" alt="${escapeHtml(alt)}"${clsAttr}${styleAttr} renderer="${escapeHtml(parallaxCfg.renderer)}" strength="${escapeHtml(parallaxCfg.strength)}" smoothing="${escapeHtml(parallaxCfg.smoothing)}" trigger="${escapeHtml(parallaxCfg.trigger)}" trigger-target="${escapeHtml(parallaxCfg.triggerTarget)}" idle="${escapeHtml(parallaxCfg.idle)}" multiplier="${escapeHtml(mult)}" focus-depth="${escapeHtml(parallaxCfg.focusDepth)}" zoom="${escapeHtml(parallaxCfg.zoom)}" focus-blur="${escapeHtml(parallaxCfg.focusBlur)}" focus-blur-on="${escapeHtml(parallaxCfg.focusBlurOn)}"></img-auto-parallax>`;
      }

      // Helper to render the hero media (supports video autoplay muted, detailRatio + local 3D Auto-Parallax)
      function renderHeroImageHtml(src, pos) {
        if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(src)) {
          return `<video class="project-hero-inline-video" src="${escapeHtml(src)}" autoplay muted loop playsinline disablepictureinpicture controlslist="nodownload noplaybackrate noremoteplayback" style="object-position: ${escapeHtml(pos)};"></video>`;
        }
        if (useAutoParallax && depthMaps[src]) {
          return `
            <div class="parallax-hero-stage">
              ${renderParallaxImg(src, current.title, "", `object-position: ${pos};`, false)}
            </div>
          `;
        }
        return `<img src="${escapeHtml(src)}"${srcsetAttrs(src, "100vw", true)} alt="${escapeHtml(current.title)}" fetchpriority="high" decoding="async" style="object-position: ${escapeHtml(pos)};" />`;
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
        const videoBtnUrl = (current.videoButtonUrl || "").trim();
        const videoBtnText = (current.videoButtonText || "").trim() || "Jetzt zum Video";
        const videoBtnActive = Boolean(current.videoButtonEnabled && videoBtnUrl);
        const wrapVideoHtml = (videoHtml) => videoBtnActive
          ? `<a href="${escapeHtml(safeUrl(videoBtnUrl))}" target="_blank" rel="noopener noreferrer" class="project-video-link" aria-label="${escapeHtml(videoBtnText)}">${videoHtml}<span class="project-video-overlay"><span class="project-video-overlay-label">${escapeHtml(videoBtnText)}</span></span></a>`
          : videoHtml;

        const videoBesideAbout = current.videoBesideAbout !== undefined
          ? Boolean(current.videoBesideAbout)
          : Boolean(current.isVerticalVideo);
        const rawVideoAspect = current.videoAspect || (current.isVerticalVideo ? "9/16" : "16/9");
        const allowedVideoAspects = new Set(["original", "16/9", "4/3", "1/1", "4/5", "9/16"]);
        const videoAspect = allowedVideoAspects.has(rawVideoAspect) ? rawVideoAspect : "16/9";
        const videoAspectSlug = videoAspect.replace("/", "-");
        const videoSplitClass = videoAspect === "original"
          ? "is-original"
          : (videoAspect === "16/9" || videoAspect === "4/3")
            ? "is-landscape"
            : videoAspect === "1/1"
              ? "is-square"
              : "is-portrait";

        if (current.localVideo && videoBesideAbout) {
          heroEl.classList.add("project-hero-media--vertical");
          if (current.detailRatio) heroEl.classList.add(`ratio-${current.detailRatio}`);
          const topImgBlock = explicitDetailSrc
            ? `<div class="project-hero-image-wrap">${renderHeroImageHtml(explicitDetailSrc, detailPos)}</div>`
            : "";
          heroEl.innerHTML = `
            ${topImgBlock}
            <div class="project-vertical-split ${videoSplitClass}">
              <div class="project-vertical-player video-ratio-${videoAspectSlug}">
                ${wrapVideoHtml(`<video src="${escapeHtml(current.localVideo)}" poster="${escapeHtml(detailSrc || "")}" autoplay muted loop playsinline disablepictureinpicture controlslist="nodownload noplaybackrate noremoteplayback"></video>`)}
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
            <div class="project-hero-video video-ratio-${videoAspectSlug}">
              ${wrapVideoHtml(`<video src="${escapeHtml(current.localVideo)}" poster="${escapeHtml(detailSrc || "")}" autoplay muted loop playsinline disablepictureinpicture controlslist="nodownload noplaybackrate noremoteplayback"></video>`)}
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

      // Editorial Gallery: full-width chronological rows
      // - CMS solo (item.solo or format === "wide"): 1 full-width row
      // - Landscape (r >= 1.15): up to 2 per row (3 slots of 6)
      // - Portrait/Square (r < 1.15): up to 3 per row on desktop >= 1200px (2 slots), up to 2 on tablet (3 slots)
      if (galleryEl) {
        const rawImgs = current.gallery || [];
        const activeHeroSrc = (current.detailHeroImage || "").trim() || current.heroImage;
        const imgs = rawImgs.filter((item) => {
          const src = typeof item === "string" ? item : item.src;
          return src !== activeHeroSrc || rawImgs.length > 1;
        });
        if (imgs.length) {
          const fallbackRatio = { wide: 1.5, landscape: 1.5, square: 1.0, portrait: 0.75 };
          const clsMap = {
            wide: "gallery-wide",
            portrait: "gallery-portrait",
            original: "gallery-original",
            landscape: "gallery-landscape",
            square: "gallery-square"
          };

          function estimateRatio(src, fmt) {
            if (fmt === "wide" || fmt === "landscape") return 1.5;
            if (fmt === "square") return 1.0;
            const list = mediaVariants[src];
            if (Array.isArray(list) && list.length && list[0].w) {
              const m = String(list[0].src || "").match(/-(\d+)w\./);
              const cap = m ? Number(m[1]) : 800;
              if (cap > 0 && list[0].w < cap) {
                return list[0].w / cap;
              }
            }
            return fallbackRatio[fmt] || 1.33;
          }

          const frames = imgs.map((item, i) => {
            const src = typeof item === "string" ? item : item.src;
            const fmt = typeof item === "string" ? "" : item.format || "";
            const isSolo = typeof item === "object" && item !== null ? Boolean(item.solo) || fmt === "wide" : false;
            const objPos = typeof item === "object" && item !== null && item.objectPosition ? item.objectPosition : "";
            const zoomPos = typeof item === "object" && item !== null && item.zoomPosition ? item.zoomPosition : objPos;
            const stdScale = typeof item === "object" && item !== null && Number(item.stdScale) > 1 ? Number(item.stdScale) : 1;
            const rawZoomScale = typeof item === "object" && item !== null && Number(item.zoomScale) > 1 ? Number(item.zoomScale) : 0;
            const zoomScale = rawZoomScale > 1 ? rawZoomScale : Math.max(stdScale, 1.04);
            const cropPos = zoomPos || objPos;
            const cls = clsMap[fmt] || "";
            const wrap = document.createElement("div");
            wrap.className = `gallery-nudge-frame${cls ? ` ${cls}` : ""}`;
            wrap.dataset.fmt = fmt;
            wrap.dataset.solo = isSolo ? "1" : "0";
            wrap.dataset.estR = estimateRatio(src, fmt).toFixed(4);
            if (rawZoomScale > 1.01) wrap.dataset.cropLimit = rawZoomScale.toFixed(3);
            wrap.setAttribute("data-reveal", "");

            const posCss = [
              cropPos ? `object-position: ${escapeHtml(cropPos)};` : "",
              objPos ? `--std-origin: ${escapeHtml(objPos)};` : "",
              zoomPos ? `--zoom-origin: ${escapeHtml(zoomPos)};` : "",
              stdScale > 1 ? `--std-scale: ${stdScale.toFixed(2)};` : "",
              `--hover-scale: ${zoomScale.toFixed(2)};`
            ].filter(Boolean).join(" ");

            if (useAutoParallax && depthMaps[src]) {
              wrap.innerHTML = renderParallaxImg(src, `${current.title} Bild ${i + 1}`, cls, posCss, true);
            } else {
              const gallerySizes = isSolo
                ? "100vw"
                : "(max-width: 809px) 100vw, (max-width: 1199px) 50vw, 40vw";
              // Eager decode on project detail galleries prevents row reshuffling while scrolling
              const styleAttr = posCss ? ` style="${posCss}"` : "";
              const imgTag = `<img src="${escapeHtml(src)}"${srcsetAttrs(src, gallerySizes, isSolo)} alt="${escapeHtml(current.title)} Bild ${i + 1}" decoding="async"${styleAttr} />`;
              wrap.innerHTML = `<div class="nudge-parallax-track">${imgTag}</div>`;
            }
            return wrap;
          });

          const desktopRowMQ = window.matchMedia("(min-width: 1200px)");
          let layoutRaf = 0;
          function layoutGalleryRows() {
            layoutRaf = 0;
            const portraitSlots = desktopRowMQ.matches ? 2 : 3;
            const rows = [];
            let curRow = null;

            frames.forEach((frame) => {
              const img = frame.querySelector("img");
              const fmt = frame.dataset.fmt || "";
              const isSolo = frame.dataset.solo === "1";
              const natR = img && img.naturalWidth > 0 && img.naturalHeight > 0
                ? img.naturalWidth / img.naturalHeight
                : (parseFloat(frame.dataset.estR) || 0.8);
              const r = Math.min(2.4, Math.max(0.5, natR));
              frame.style.setProperty("--r", r.toFixed(4));
              frame.classList.toggle("is-portrait", r < 0.99);

              if (isSolo) {
                curRow = null;
                rows.push({ solo: true, items: [{ frame, r }] });
                return;
              }

              const isLandscape = fmt === "landscape" || r >= 1.15;
              const slots = isLandscape ? 3 : portraitSlots;
              if (!curRow || curRow.slots + slots > 6) {
                curRow = { solo: false, slots, items: [{ frame, r }] };
                rows.push(curRow);
              } else {
                curRow.slots += slots;
                curRow.items.push({ frame, r });
              }
            });

            const frag = document.createDocumentFragment();
            rows.forEach((row) => {
              const rowEl = document.createElement("div");
              const isSinglePortrait = !row.solo && row.items.length === 1 && row.items[0].r < 1.15;
              rowEl.className = row.solo
                ? "gallery-row gallery-row--solo"
                : isSinglePortrait
                  ? "gallery-row gallery-row--single-portrait"
                  : "gallery-row gallery-row--multi";
              row.items.forEach(({ frame, r }) => {
                frame.style.flex = row.items.length > 1 ? `${r.toFixed(4)} 1 0%` : "";
                rowEl.appendChild(frame);
              });
              frag.appendChild(rowEl);
            });

            galleryEl.replaceChildren(frag);
            applyCropLimits();
            refreshNudgeParallax?.();
          }

          function applyCropLimits() {
            frames.forEach((frame) => {
              const limit = parseFloat(frame.dataset.cropLimit || "0");
              frame.style.minHeight = "";
              frame.style.maxHeight = "";
              if (!(limit > 1.01)) return;
              const r = parseFloat(frame.style.getPropertyValue("--r")) || 1;
              const w = frame.clientWidth;
              if (w < 40) return;
              if (r >= 1) {
                // Landscape: never crop shorter in height than the orange box height allows
                const minH = Math.round(w / (r * limit));
                frame.style.minHeight = `${minH}px`;
                frame.style.maxHeight = `max(var(--gallery-max-h), ${minH}px)`;
              } else {
                // Portrait: never crop narrower in width than the orange box width allows
                const maxH = Math.round((w * limit) / r);
                frame.style.maxHeight = `min(var(--gallery-max-h), ${maxH}px)`;
              }
            });
          }

          function scheduleGalleryLayout() {
            if (!layoutRaf) layoutRaf = requestAnimationFrame(layoutGalleryRows);
          }

          frames.forEach((frame) => {
            const img = frame.querySelector("img");
            if (img && !img.complete) {
              img.addEventListener("load", scheduleGalleryLayout, { once: true });
            }
          });
          if (desktopRowMQ.addEventListener) {
            desktopRowMQ.addEventListener("change", scheduleGalleryLayout);
          }
          if ("ResizeObserver" in window) {
            new ResizeObserver(() => applyCropLimits()).observe(galleryEl);
          }

          layoutGalleryRows();
        } else {
          galleryEl.style.display = "none";
        }
      }

      // Load self-hosted img-auto-parallax runtime ONLY if hero depth map was mounted immediately
      if (mountedLocalParallax) {
        ensureParallaxRuntime();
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

      // Next 2 projects in exact 50/50 landscape split (with scroll nudge parallax)
      if (nextGrid && projects.length >= 2) {
        const idx = projects.findIndex((p) => p.id === current.id);
        const startIdx = idx === -1 ? 0 : idx + 1;
        const nextTwo = [
          projects[startIdx % projects.length],
          projects[(startIdx + 1) % projects.length]
        ];
        nextGrid.innerHTML = nextTwo.map((p) => renderCard(p, "ratio-landscape", true, { nudge: false, sizes: "(max-width: 809px) 100vw, 50vw" })).join("");
        nextGrid.querySelectorAll(".project-media").forEach((media) => {
          const hasVisualMedia = media.querySelector("img, video");
          if (!hasVisualMedia) return;
          const track = document.createElement("div");
          track.className = "next-parallax-track";
          Array.from(media.childNodes).forEach((node) => {
            if (node.nodeType === 1 && node.classList.contains("media-badge")) return;
            track.appendChild(node);
          });
          media.insertBefore(track, media.firstChild);
        });
        observeLazyVideos();
        bindLazyHoverImages(nextGrid);
      }
    }
  }

  // =========================================
  // ENACTUS KÖLN CASE STUDY (eigener Mittelteil)
  // =========================================
  function initEnactusCase(current) {
    const root = document.getElementById("enactus-case");
    if (!root) return;
    document.body.classList.add("is-enactus-case");
    root.hidden = false;

    const ep = current && current.enactusPage && typeof current.enactusPage === "object"
      ? current.enactusPage
      : null;

    const setMultiline = (el, text) => {
      const lines = String(text ?? "").split(/\r?\n/);
      el.textContent = "";
      lines.forEach((line, idx) => {
        if (idx > 0) el.appendChild(document.createElement("br"));
        el.appendChild(document.createTextNode(line));
      });
    };

    const isVideoSrc = (url) => /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(String(url || ""));
    const videoVariants = window.PORTFOLIO_VIDEO_VARIANTS || {};
    const pickVideoUrl = (url) => {
      const list = videoVariants[url];
      if (window.matchMedia("(max-width: 809px)").matches && Array.isArray(list) && list.length && list[0].src) {
        return safeUrl(list[0].src) || url;
      }
      return url;
    };

    const mergedDepthMaps = Object.assign(
      {},
      current && typeof current.parallaxDepthMaps === "object" ? current.parallaxDepthMaps : {},
      ep && typeof ep.parallaxDepthMaps === "object" ? ep.parallaxDepthMaps : {}
    );
    const defaultParallaxCfg = Object.assign(
      {
        renderer: "auto",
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
      current && current.parallax ? current.parallax : {},
      ep && ep.parallax ? ep.parallax : {}
    );

    const buildMediaElement = (slotCfg, fallbackAlt, baseClass, sizesHint, slotKey) => {
      const rawSrc = String(slotCfg.src || "").trim();
      const url = safeUrl(rawSrc);
      if (!url) return null;

      const altText = slotCfg.alt !== undefined && slotCfg.alt !== "" ? String(slotCfg.alt) : String(fallbackAlt || "");
      const fit = slotCfg.fit === "contain" ? "contain" : slotCfg.fit === "cover" ? "cover" : "";
      const pos = String(slotCfg.objectPosition || "").trim();
      const stdScale = Math.max(1, Number(slotCfg.scale) || 1);
      const zoomScale = Number(slotCfg.zoomScale) > 1 ? Number(slotCfg.zoomScale) : 0;
      const zoomPos = String(slotCfg.zoomPosition || pos || "50% 50%").trim();
      const ratio = String(slotCfg.aspectRatio || "").trim();

      const styleParts = [];
      if (fit) styleParts.push(`object-fit: ${fit};`);
      if (pos) styleParts.push(`object-position: ${pos};`);
      if (ratio && ratio !== "original") styleParts.push(`aspect-ratio: ${ratio};`);
      else if (ratio === "original") styleParts.push(`aspect-ratio: auto; height: auto;`);
      if (stdScale > 1.005) {
        styleParts.push(`transform: scale(${stdScale.toFixed(2)});`);
        styleParts.push(`transform-origin: ${pos || "50% 50%"};`);
      }

      if (isVideoSrc(url)) {
        const vid = document.createElement("video");
        vid.src = pickVideoUrl(url);
        vid.className = `${baseClass} ec-zoomable`.trim();
        vid.playsInline = true;
        vid.preload = "metadata";
        vid.controls = slotCfg.controls !== false;
        vid.autoplay = Boolean(slotCfg.autoplay);
        vid.muted = Boolean(slotCfg.muted || slotCfg.autoplay);
        vid.loop = Boolean(slotCfg.loop);
        if (slotCfg.poster) {
          const posterUrl = safeUrl(slotCfg.poster);
          if (posterUrl) vid.poster = posterUrl;
        }
        vid.setAttribute("aria-label", altText);
        if (styleParts.length) vid.style.cssText = styleParts.join(" ");

        if (slotCfg.videoButtonEnabled && slotCfg.videoButtonUrl) {
          const btnUrl = safeUrl(slotCfg.videoButtonUrl);
          if (btnUrl) {
            const link = document.createElement("a");
            link.className = "ec-video-link";
            link.href = btnUrl;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            const ov = document.createElement("span");
            ov.className = "ec-video-link-overlay";
            ov.textContent = String(slotCfg.videoButtonText || "Jetzt zum Video");
            link.appendChild(vid);
            link.appendChild(ov);
            return link;
          }
        }
        return vid;
      }

      const depthSrc = slotCfg.autoParallax && mergedDepthMaps[rawSrc] ? safeUrl(mergedDepthMaps[rawSrc]) : "";
      const pCfg = Object.assign({}, defaultParallaxCfg, slotCfg.parallax && typeof slotCfg.parallax === "object" ? slotCfg.parallax : {});
      const cls = `${baseClass} ec-zoomable`.trim();

      if (depthSrc && window.location.protocol !== "file:") {
        const img = document.createElement("img");
        img.src = url;
        img.alt = altText;
        img.loading = "lazy";
        img.decoding = "async";
        img.className = cls;
        if (styleParts.length) img.style.cssText = styleParts.join(" ");
        img.dataset.parallaxSrc = rawSrc;
        img.dataset.parallaxDepth = mergedDepthMaps[rawSrc];
        img.dataset.parallaxClass = cls;
        img.dataset.parallaxStyle = styleParts.join(" ");
        img.dataset.pRenderer = String(pCfg.renderer || "auto");
        img.dataset.pStrength = String(pCfg.strength ?? 0.02);
        img.dataset.pSmoothing = String(pCfg.smoothing ?? 650);
        img.dataset.pTrigger = String(pCfg.trigger || "auto");
        img.dataset.pTriggerTarget = String(pCfg.triggerTarget || "self");
        img.dataset.pIdle = String(pCfg.idle || "sway");
        img.dataset.pMultiplier = `${pCfg.multiplierX ?? 0.7} ${pCfg.multiplierY ?? 0.7}`;
        img.dataset.pFocusDepth = String(pCfg.focusDepth ?? 0.5);
        img.dataset.pZoom = String(pCfg.zoom || "auto");
        img.dataset.pFocusBlur = String(pCfg.focusBlur ?? 0.15);
        img.dataset.pFocusBlurOn = String(pCfg.focusBlurOn || "hover");
        return img;
      }

      const img = document.createElement("img");
      img.src = url;
      const vlist = mediaVariants[rawSrc];
      if (!/\.png(\?.*)?$/i.test(rawSrc) && Array.isArray(vlist) && vlist.length && sizesHint) {
        img.srcset = vlist.map((v) => `${v.src} ${v.w}w`).join(", ");
        img.sizes = sizesHint;
      }
      img.alt = altText;
      img.loading = slotKey === "heroLogo" || slotKey === "heroWipeBg" ? "eager" : "lazy";
      img.decoding = "async";
      img.className = cls;
      if (slotKey === "heroLogo" && slotCfg.invert === false) {
        img.classList.add("is-no-invert");
      }
      if (styleParts.length) img.style.cssText = styleParts.join(" ");
      return img;
    };

    if (ep) {
      // 1) Alle Texte anwenden
      const texts = ep.texts && typeof ep.texts === "object" ? ep.texts : {};
      root.querySelectorAll("[data-ec-field]").forEach((el) => {
        const key = el.dataset.ecField;
        if (!(key in texts)) return;
        const val = texts[key];
        if (el.dataset.ecMultiline === "1") {
          setMultiline(el, val);
        } else {
          el.textContent = String(val ?? "");
        }
      });

      // 2) Alle Links anwenden
      const links = ep.links && typeof ep.links === "object" ? ep.links : {};
      root.querySelectorAll("[data-ec-link]").forEach((el) => {
        const key = el.dataset.ecLink;
        if (key in links && links[key]) {
          const href = safeUrl(links[key]);
          if (href) el.setAttribute("href", href);
        }
      });

      // 3) HUD Labels & Akzentfarben anwenden
      const hudCfg = ep.hud && typeof ep.hud === "object" ? ep.hud : {};
      if (hudCfg.sections && typeof hudCfg.sections === "object") {
        root.querySelectorAll("[data-ec-section]").forEach((sec) => {
          const sKey = sec.dataset.ecSection;
          const sc = hudCfg.sections[sKey];
          if (!sc || typeof sc !== "object") return;
          if (sc.label) sec.dataset.hud = String(sc.label);
          if (sc.accent) sec.dataset.accent = String(sc.accent);
        });
      }

      // 4) Alle Medien-Slots anwenden
      const mediaCfg = ep.media && typeof ep.media === "object" ? ep.media : {};
      root.querySelectorAll("[data-ec-media]").forEach((slotEl) => {
        const key = slotEl.dataset.ecMedia;
        const cfg = mediaCfg[key];
        if (!cfg || typeof cfg !== "object") return;
        const src = String(cfg.src || "").trim();

        // Sonderfall Hero-Wipe Hintergrundbild
        if (key === "heroWipeBg") {
          const op = typeof cfg.overlayOpacity === "number" ? Math.max(0, Math.min(0.95, cfg.overlayOpacity)) : 0.58;
          if (src) {
            const url = safeUrl(src);
            if (url) {
              const bgPos = String(cfg.objectPosition || "50% 50%").trim();
              const bgFit = cfg.fit === "contain" ? "contain" : "cover";
              const bgScale = Math.max(1, Number(cfg.scale) || 1);
              slotEl.style.backgroundImage = "none";
              let bgImg = slotEl.querySelector(".hero-dark-wipe-bg");
              if (!bgImg) {
                bgImg = document.createElement("img");
                bgImg.className = "hero-dark-wipe-bg";
                slotEl.prepend(bgImg);
              }
              bgImg.src = url;
              bgImg.alt = String(cfg.alt || "");
              bgImg.style.objectFit = bgFit;
              bgImg.style.objectPosition = bgPos;
              bgImg.style.transform = bgScale > 1.005 ? `scale(${bgScale.toFixed(2)})` : "";
              bgImg.style.transformOrigin = bgPos;
              let scrim = slotEl.querySelector(".hero-dark-wipe-scrim");
              if (!scrim) {
                scrim = document.createElement("div");
                scrim.className = "hero-dark-wipe-scrim";
                bgImg.after(scrim);
              }
              scrim.style.background = `rgba(10, 10, 10, ${op})`;
            }
          }
          return;
        }

        // Sonderfall Hero-Logo
        if (key === "heroLogo") {
          if (!src) return;
          const img = slotEl.querySelector("#hero-logo");
          if (img) {
            const url = safeUrl(src);
            if (url) img.src = url;
            if (cfg.alt !== undefined) img.alt = String(cfg.alt);
            img.classList.toggle("is-no-invert", cfg.invert === false);
            if (cfg.fit) img.style.objectFit = cfg.fit;
            if (cfg.objectPosition) img.style.objectPosition = cfg.objectPosition;
          }
          return;
        }

        // Leerer Slot (Platzhalter stehen lassen, Text oben bereits synchronisiert)
        if (!src) return;

        // Zoom-Hover CSS Variablen auf dem Container setzen
        const zScale = Number(cfg.zoomScale) > 1 ? Number(cfg.zoomScale) : 0;
        if (zScale > 1.005) {
          slotEl.classList.add("ec-has-zoom");
          slotEl.style.setProperty("--ec-hover-scale", zScale.toFixed(2));
          slotEl.style.setProperty("--ec-zoom-origin", String(cfg.zoomPosition || cfg.objectPosition || "50% 50%"));
        }

        const isPlaceholderSlot =
          slotEl.classList.contains("video-slot") ||
          slotEl.classList.contains("rivo-slot") ||
          slotEl.classList.contains("rm-slot") ||
          slotEl.classList.contains("shirt-slot") ||
          slotEl.classList.contains("one-thumb");

        const baseCls = key === "rivopumpSignet"
          ? "rivo-signet"
          : key === "rivopumpRiverPhoto"
            ? "rm-photo"
            : isPlaceholderSlot
              ? "ec-slot-media"
              : "";

        const built = buildMediaElement(cfg, cfg.alt || "", baseCls, "(max-width: 920px) 100vw, 50vw", key);
        if (!built) return;
        slotEl.replaceChildren(built);

        if (cfg.aspectRatio && cfg.aspectRatio !== "original" && isPlaceholderSlot) {
          slotEl.style.aspectRatio = cfg.aspectRatio;
        }
      });
    } else if (current) {
      // Fallback für ältere Einträge ohne enactusPage
      const kickerParts = [current.role, current.year]
        .map((v) => String(v || "").trim())
        .filter(Boolean);
      const heroKicker = root.querySelector(".hero-top .mono");
      if (heroKicker && kickerParts.length) {
        heroKicker.textContent = kickerParts.join(" · ");
      }

      const heroLead = root.querySelector(".hero-lead");
      const introText = String(current.intro || "").trim();
      if (heroLead && introText) heroLead.textContent = introText;

      const heroWipeEl = root.querySelector("#hero-wipe");
      const heroImg = safeUrl(current.heroImage);
      if (heroWipeEl && heroImg) {
        const bgPos = String(current.objectPosition || "center center").trim();
        heroWipeEl.style.backgroundImage = `linear-gradient(rgba(10, 10, 10, 0.58), rgba(10, 10, 10, 0.58)), url("${heroImg.replace(/"/g, "%22")}")`;
        heroWipeEl.style.backgroundPosition = bgPos;
      }

      const aboutArr = Array.isArray(current.about) ? current.about : [];
      const actParas = root.querySelectorAll("#innodom .act-card > p");
      actParas.forEach((pEl, i) => {
        const txt = String(aboutArr[i] || "").trim();
        if (txt) pEl.textContent = txt;
      });

      const galleryArr = Array.isArray(current.gallery) ? current.gallery : [];
      const currFigures = root.querySelectorAll("#innodom .curriculum-thumbs figure");
      currFigures.forEach((fig, i) => {
        const item = galleryArr[i];
        const rawSrc = typeof item === "string" ? item : item && item.src;
        const imgUrl = safeUrl(rawSrc);
        const imgEl = fig.querySelector("img");
        if (imgEl && imgUrl) imgEl.src = imgUrl;
        const cap = item && typeof item === "object" ? String(item.caption || "").trim() : "";
        const capEl = fig.querySelector("figcaption");
        if (capEl && cap) capEl.textContent = cap;
      });
    }

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const heroTrack = root.querySelector("#hero-track");
    const heroLogo = root.querySelector("#hero-logo");
    const heroLine = root.querySelector("#hero-line");
    const heroWipe = root.querySelector("#hero-wipe");
    const rivoHero = root.querySelector("#rivopump");
    const rotor = root.querySelector("#waterwheel-rotor");
    const hudPill = root.querySelector("#hud-pill");
    const hudDot = root.querySelector("#hud-dot");
    const hudFill = root.querySelector("#hud-fill");
    const hudLabel = root.querySelector("#hud-label");
    const hudSections = [...root.querySelectorAll("[data-hud]")];
    const footer = document.getElementById("footer");

    let ticking = false;
    const onScroll = () => {
      ticking = false;
      const vh = window.innerHeight;
      const caseRect = root.getBoundingClientRect();
      const caseProg = Math.min(1, Math.max(0, -caseRect.top / Math.max(1, caseRect.height - vh)));
      const footerTop = footer ? footer.getBoundingClientRect().top : Infinity;

      if (hudPill) {
        hudPill.classList.toggle("is-show", caseRect.top < -vh * 0.35 && caseRect.bottom > vh * 0.6 && footerTop > vh * 0.8);
        hudFill.style.width = `${caseProg * 100}%`;
        let activeEl = hudSections[0];
        for (const el of hudSections) {
          if (el.getBoundingClientRect().top <= vh * 0.48) activeEl = el;
        }
        if (activeEl) {
          const acc = activeEl.dataset.accent || "#ffc222";
          hudLabel.textContent = activeEl.dataset.hud;
          hudLabel.style.color = acc;
          hudDot.style.background = acc;
          hudFill.style.background = acc;
        }
      }

      if (reduce) return;

      if (heroTrack) {
        const hr = heroTrack.getBoundingClientRect();
        const hProg = Math.min(1, Math.max(0, -hr.top / Math.max(1, hr.height - vh)));
        if (heroLine) heroLine.style.strokeDashoffset = String(1200 * (1 - Math.min(1, hProg * 2.2)));
        if (heroLogo) heroLogo.style.transform = `translateY(${hProg * -32}px) scale(${1 + hProg * 0.06})`;
        const wipeProg = Math.min(1, Math.max(0, (hProg - 0.38) / 0.52));
        if (heroWipe) heroWipe.style.clipPath = `inset(${(1 - wipeProg) * 100}% 0 0 0)`;
      }

      if (rivoHero && rotor) {
        const rr = rivoHero.getBoundingClientRect();
        const rProg = Math.min(1, Math.max(0, (vh - rr.top) / (rr.height + vh)));
        rotor.style.transform = `rotate(${rProg * 360}deg)`;
      }
    };

    window.addEventListener("scroll", () => {
      if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();

    const revealEls = root.querySelectorAll(".reveal");
    if (reduce) {
      revealEls.forEach((el) => el.classList.add("is-in"));
      return;
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.1 });
    revealEls.forEach((el) => io.observe(el));
  }

  // =========================================
  // FRAMER APPEAR & SCROLL ANIMATIONS
  // =========================================
  function initAppear() {
    const headerEls = [
      document.querySelector(".wordmark"),
      ...document.querySelectorAll(".nav-center .nav-link")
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
    if (prefersReducedMotion || isCoarsePointer) return;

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
        updateHeroAndAtd?.(currentY, dt);
        rafId = null;
        smoothScrollTicking = false;
        return;
      }

      window.scrollTo(0, currentY);
      scrollParallaxUpdates.forEach((fn) => fn());
      updateScrollCueAndProgress?.();
      updateHeroAndAtd?.(currentY, dt);
      rafId = requestAnimationFrame(tick);
    }

    function startTick() {
      if (!rafId) {
        smoothScrollTicking = true;
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    let introDetentCaught = false;
    window.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey || document.body.style.overflow === "hidden") return;
        e.preventDefault();
        const delta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
        const landingY = Number(heroIntroLandingY) || 0;

        if (landingY > 0) {
          // Reset soft detent whenever user scrolls back into the intro zone
          if (targetY < landingY - 12) {
            introDetentCaught = false;
          }
          if (delta > 0) {
            // Soft catch right when the zoomed hero arrives at its section
            if (!introDetentCaught && targetY < landingY && targetY + delta * 1.05 >= landingY) {
              targetY = landingY;
              introDetentCaught = true;
              startTick();
              return;
            }
            // Minimal scroll resistance right after landing so the Works filter tabs get a moment of visibility
            if (targetY >= landingY - 2 && targetY < landingY + 140) {
              targetY = clamp(targetY + delta * 0.28);
              startTick();
              return;
            }
          }
        }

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
  // UNIFIED SCROLL-PARALLAX FACTORY
  // Moves oversized tracks inside fixed frames as the user scrolls.
  // =========================================
  function createScrollParallax({ selector, maxShift, margin, pad, dynamic = false }) {
    if (prefersReducedMotion) return null;
    let items = [];
    let ticking = false;

    function collect() {
      items = Array.from(document.querySelectorAll(selector))
        .map((track) => ({ media: track.parentElement, track }))
        .filter((x) => x.media);
      items.forEach(({ track }) => {
        track.style.top = `-${maxShift + pad}px`;
        track.style.bottom = `-${maxShift + pad}px`;
      });
      update();
    }

    function update() {
      ticking = false;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      items.forEach(({ media, track }) => {
        const rect = media.getBoundingClientRect();
        if (rect.bottom < -margin || rect.top > vh + margin) return;
        const progress = (vh - rect.top) / (vh + rect.height);
        const clamped = Math.max(0, Math.min(1, progress));
        const y = (clamped - 0.5) * 2 * maxShift;
        track.style.transform = `translate3d(0px, ${y.toFixed(2)}px, 0px)`;
      });
    }

    function requestUpdate() {
      if (smoothScrollTicking) return;
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    collect();
    if (!items.length && !dynamic) return null;
    scrollParallaxUpdates.push(update);
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate, { passive: true });
    return { collect, update };
  }

  function initScrollParallaxes() {
    const aboutTrack = document.querySelector(".about-portrait .about-parallax-track");
    const aboutShift =
      site && typeof site.aboutScrollParallax === "number" ? site.aboutScrollParallax : 64;
    if (aboutTrack && !prefersReducedMotion) {
      if (aboutShift <= 0) {
        aboutTrack.style.top = "0px";
        aboutTrack.style.bottom = "0px";
        aboutTrack.style.transform = "translate3d(0px, 0px, 0px)";
      } else {
        createScrollParallax({ selector: ".about-portrait .about-parallax-track", maxShift: aboutShift, margin: 200, pad: 8 });
      }
    }

    createScrollParallax({ selector: ".next-project-band .project-media .next-parallax-track", maxShift: 42, margin: 200, pad: 8 });

    const nudge = createScrollParallax({ selector: ".nudge-parallax-track", maxShift: 22, margin: 160, pad: 6, dynamic: true });
    if (nudge) refreshNudgeParallax = nudge.collect;
  }

  // =========================================
  // SCROLL CUE FADE-OUT & 1PX READING PROGRESS BAR
  // =========================================
  function initScrollCueAndProgress() {
    const cue = document.getElementById("scroll-cue");
    const bar = document.getElementById("scroll-progress-bar");
    if (!cue && !bar) return;

    let ticking = false;
    function update() {
      ticking = false;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      if (cue) {
        cue.classList.toggle("is-hidden", y > 40);
      }
      if (bar) {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const progress = Math.max(0, Math.min(1, y / max));
        bar.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
    }

    function requestUpdate() {
      if (smoothScrollTicking) return;
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }

    updateScrollCueAndProgress = update;
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate, { passive: true });
    update();
  }

  // =========================================
  // ANIMATED 1PX HAIRLINE SEPARATORS ([data-separator])
  // =========================================
  function initSeparators() {
    const seps = Array.from(document.querySelectorAll("[data-separator]"));
    if (!seps.length) return;
    if (prefersReducedMotion) {
      seps.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -5% 0px", threshold: 0 }
    );
    seps.forEach((el) => obs.observe(el));
  }

  // =========================================
  // FLOATING SCROLL-NAV (ATD -> ATDOAN' & CONTACT -> MENU)
  // Zero per-frame layout reads: driven by IntersectionObserver on .site-header
  // =========================================
  function initFloatingNav() {
    const floatNav = document.getElementById("scroll-float-nav");
    const navLogo = document.getElementById("nav-logo-wrap");
    const menuW = document.getElementById("menu-w");
    const menuTrigger = document.getElementById("menu-trigger");
    const menuLabel = document.getElementById("menu-label");
    const mobileOverlay = document.getElementById("mobile-overlay");
    if (!floatNav) return;

    const isMobile = () => window.innerWidth <= 809.98;
    const letterGlyphs = Array.from(document.querySelectorAll(".nav-letter-glyph"));

    function shuffle(arr) {
      const a = Array.from(arr);
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    function openOverlay() {
      if (!mobileOverlay || !menuW || !menuTrigger) return;
      mobileOverlay.classList.add("is-open");
      mobileOverlay.setAttribute("aria-hidden", "false");
      menuW.classList.add("is-open");
      menuTrigger.setAttribute("aria-expanded", "true");
      if (menuLabel) menuLabel.textContent = "CLOSE";
      document.body.classList.add("is-mobile-menu-open");
    }

    function closeOverlay() {
      if (!mobileOverlay || !menuW || !menuTrigger) return;
      mobileOverlay.classList.remove("is-open");
      mobileOverlay.setAttribute("aria-hidden", "true");
      menuW.classList.remove("is-open");
      menuTrigger.setAttribute("aria-expanded", "false");
      if (menuLabel) menuLabel.textContent = "MENU";
      document.body.classList.remove("is-mobile-menu-open");
    }

    function closeDesktopMenu() {
      menuW?.classList.remove("is-open");
      menuTrigger?.setAttribute("aria-expanded", "false");
    }
    closeDesktopMenuRef = closeDesktopMenu;

    if (navLogo && letterGlyphs.length) {
      navLogo.addEventListener("mouseenter", () => {
        if (isMobile()) return;
        shuffle(letterGlyphs).forEach((g, idx) => {
          g.style.transitionDelay = `${idx * 38}ms`;
        });
        navLogo.classList.add("is-expanded");
      });
      navLogo.addEventListener("mouseleave", () => {
        if (isMobile()) return;
        letterGlyphs.forEach((g, idx) => {
          g.style.transitionDelay = `${(letterGlyphs.length - 1 - idx) * 20}ms`;
        });
        navLogo.classList.remove("is-expanded");
      });
    }

    menuTrigger?.addEventListener("click", () => {
      if (isMobile()) {
        if (mobileOverlay?.classList.contains("is-open")) closeOverlay();
        else openOverlay();
      } else {
        if (!menuW) return;
        const nextOpen = !menuW.classList.contains("is-open");
        menuW.classList.toggle("is-open", nextOpen);
        menuTrigger.setAttribute("aria-expanded", String(nextOpen));
      }
    });

    document.querySelectorAll(".mobile-overlay-link, .menu-item-link").forEach((lnk) => {
      lnk.addEventListener("click", () => {
        closeOverlay();
        menuW?.classList.remove("is-open");
        menuTrigger?.setAttribute("aria-expanded", "false");
      });
    });

    document.addEventListener("click", (e) => {
      if (!isMobile() && menuW && !menuW.contains(e.target)) {
        menuW.classList.remove("is-open");
        menuTrigger?.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeOverlay();
        menuW?.classList.remove("is-open");
        menuTrigger?.setAttribute("aria-expanded", "false");
      }
    });

    window.addEventListener("resize", () => {
      if (!isMobile() && mobileOverlay?.classList.contains("is-open")) {
        closeOverlay();
      }
    }, { passive: true });
  }

  // =========================================
  // BLACK STATEMENT FOOTER REVEAL + ELASTIC LETTER BOUNCE
  // =========================================
  function initStatementFooter() {
    const footer = document.querySelector(".nothin-footer");
    if (!footer) return;

    const svgWrap = document.getElementById("footer-svg-w");
    const allLetters = Array.from(footer.querySelectorAll(".footer-letter"));
    const revealLetters = Array.from(footer.querySelectorAll(".footer-letter--reveal"));
    const apos = footer.querySelector(".footer-apos");

    [...allLetters, ...(apos ? [apos] : [])].forEach((el) => {
      el.addEventListener("mouseenter", () => {
        if (prefersReducedMotion || el.dataset.bouncing === "1") return;
        el.dataset.bouncing = "1";
        el.classList.remove("is-bouncing");
        void el.getBoundingClientRect();
        el.classList.add("is-bouncing");
        const onEnd = () => {
          el.classList.remove("is-bouncing");
          delete el.dataset.bouncing;
          el.removeEventListener("animationend", onEnd);
        };
        el.addEventListener("animationend", onEnd);
      });
    });

    const backTop = document.getElementById("back-to-top-btn");
    backTop?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });

    if (prefersReducedMotion) {
      footer.classList.add("is-revealed");
      svgWrap?.classList.add("is-overflow-visible");
      return;
    }

    let triggered = false;
    function runReveal() {
      if (triggered) return;
      triggered = true;
      footer.classList.add("is-revealed");

      const shuffled = Array.from(revealLetters);
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      let maxEnd = 0;
      shuffled.forEach((letter, idx) => {
        const delay = 160 + idx * 55;
        const duration = 1100;
        maxEnd = Math.max(maxEnd, delay + duration);
        const anim = letter.animate(
          [{ transform: "translateY(120%)" }, { transform: "translateY(0%)" }],
          { duration, delay, easing: "cubic-bezier(0.76, 0, 0.24, 1)", fill: "forwards" }
        );
        anim.onfinish = () => {
          letter.style.transform = "translateY(0%)";
          anim.cancel();
        };
      });

      if (apos) {
        const aposDelay = 780;
        const aposDuration = 600;
        maxEnd = Math.max(maxEnd, aposDelay + aposDuration);
        const anim = apos.animate(
          [{ transform: "scale(0)" }, { transform: "scale(1)" }],
          { duration: aposDuration, delay: aposDelay, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)", fill: "forwards" }
        );
        anim.onfinish = () => {
          apos.style.transform = "scale(1)";
          anim.cancel();
        };
      }

      window.setTimeout(() => {
        svgWrap?.classList.add("is-overflow-visible");
      }, maxEnd + 40);
    }

    triggerFooterReveal = runReveal;

    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        obs.disconnect();
        runReveal();
      },
      { rootMargin: "0px 0px -5% 0px", threshold: 0 }
    );
    obs.observe(footer);
  }

  // =========================================
  // GPU HERO INTRO (>= 1200px, 1920px CAPPED) + 3-PHASE ATD LOGO JOURNEY
  // Zero per-frame getBoundingClientRect() & zero width/height scroll mutations
  // =========================================
  function initHeroIntroAndAtdJourney() {
    const floatingAtdDock = document.getElementById("floating-atd-dock");
    const navLogo = document.getElementById("nav-logo-wrap");
    const navLogoStatic = document.getElementById("nav-logo-static");
    const footerAtdSlot = document.getElementById("footer-atd-slot");
    const footer = document.getElementById("footer");
    if (!floatingAtdDock || !navLogo || !navLogoStatic || !footerAtdSlot || !footer) return;

    const siteHeader = document.getElementById("hero") || document.querySelector(".site-header");
    const pageWrap = document.querySelector(".page-wrap");
    const heroWordmark = document.querySelector(".site-header .wordmark");
    const heroAtdSvg = document.getElementById("hero-atd-svg");
    const heroIntroBackdrop = document.getElementById("hero-intro-backdrop");
    const heroIntroStatement = document.getElementById("hero-intro-statement");
    const hiSeg1 = document.getElementById("hi-seg-1");
    const hiSeg2 = document.getElementById("hi-seg-2");
    const heroIntroMedia = document.getElementById("hero-intro-media");
    const heroIntroImg = document.getElementById("hero-intro-img");
    const heroIntroVideo = document.getElementById("hero-intro-video");
    const heroIntroSpacer = document.getElementById("hero-intro-spacer");
    const statementText = document.querySelector(".statement-text");
    const stmtLine1 = document.getElementById("stmt-line-1");
    const stmtLine2 = document.getElementById("stmt-line-2");
    const floatContact = document.getElementById("float-contact-link");
    const menuW = document.getElementById("menu-w");
    const mobileOverlay = document.getElementById("mobile-overlay");

    const DOCK_BASE_W = 662;
    const DOCK_BASE_H = 220;

    const clampVal = (v, min, max) => (v < min ? min : v > max ? max : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    function parseObjPos(str) {
      const s = String(str || "center 22%").trim().toLowerCase().split(/\s+/);
      const toFrac = (tok, def) => {
        if (!tok) return def;
        if (tok === "left" || tok === "top") return 0;
        if (tok === "center") return 0.5;
        if (tok === "right" || tok === "bottom") return 1;
        if (tok.endsWith("%")) return clampVal(parseFloat(tok) / 100, 0, 1);
        return def;
      };
      return { x: toFrac(s[0], 0.5), y: toFrac(s[1], 0.5) };
    }

    const layout = {
      vh: window.innerHeight || 900,
      headerHeight: 160,
      headerReleaseY: 0,
      morphDistance: 220,
      heroIntroDistance: 300,
      heroStartRect: null,
      navRect: null,
      heroIntroMediaStart: null,
      heroIntroBox: null,
      heroIntroSeg1Start: null,
      heroIntroSeg2Start: null,
      stmt1Doc: null,
      stmt2Doc: null,
      firstMediaDoc: null,
      firstMediaEl: null,
      footerDocTop: 0,
      footerHeight: 600,
      footerAtdSlotDoc: null,
      imgNatW: 1600,
      imgNatH: 1067,
      imgReady: false,
      vidNatW: 0,
      vidNatH: 0,
      vidReady: false,
      imgPos: { x: 0.5, y: 0.22 },
    };

    const state = {
      dockP: 0,
      isDockingActive: false,
      menuVisible: false,
      dockRaf: null,
      lastTime: 0,
    };

    function isHeroIntroActive() {
      return (
        page === "home" &&
        !prefersReducedMotion &&
        window.innerWidth >= 810 &&
        (homeCurrentFilter === "preview" || homeCurrentFilter === "all") &&
        Boolean(heroIntroMedia && heroIntroStatement && hiSeg1 && hiSeg2)
      );
    }

    function measureLayout() {
      const vh = document.documentElement.clientHeight || window.innerHeight || 900;
      const scrollY = window.scrollY || 0;
      const scrollX = window.scrollX || 0;
      layout.vh = vh;

      const heroIntroOn = isHeroIntroActive();
      document.documentElement.classList.toggle("has-hero-intro", heroIntroOn);

      const headerHeight = siteHeader ? siteHeader.offsetHeight : 160;
      layout.headerHeight = headerHeight;

      if (heroIntroOn) {
        document.documentElement.style.setProperty("--header-hold-h", `${headerHeight}px`);
      } else {
        document.documentElement.style.removeProperty("--header-hold-h");
        if (siteHeader) siteHeader.style.transform = "";
      }

      layout.morphDistance =
        window.innerWidth <= 809.98
          ? Math.max(headerHeight + 40, 140)
          : Math.max(headerHeight + 60, 220);

      // Measure resting header ATD SVG
      if (heroAtdSvg) {
        const rect = heroAtdSvg.getBoundingClientRect();
        let offsetX = 0;
        let offsetY = 0;
        if (heroWordmark && typeof DOMMatrix !== "undefined") {
          const wmT = window.getComputedStyle(heroWordmark).transform;
          if (wmT && wmT !== "none") {
            const m = new DOMMatrix(wmT);
            offsetX = m.m41;
            offsetY = m.m42;
          }
        }
        let headerOffsetY = 0;
        if (heroIntroOn && siteHeader && typeof DOMMatrix !== "undefined") {
          const hT = window.getComputedStyle(siteHeader).transform;
          if (hT && hT !== "none") {
            headerOffsetY = new DOMMatrix(hT).m42;
          }
        }
        layout.heroStartRect = {
          left: rect.left + (heroIntroOn ? 0 : scrollX) - offsetX,
          top: rect.top + (heroIntroOn ? -headerOffsetY : scrollY) - offsetY,
          width: rect.width,
          height: rect.height,
        };
      }

      // Measure fixed floating nav static ATD
      const navBox = navLogoStatic.getBoundingClientRect();
      layout.navRect = {
        left: navBox.left,
        top: navBox.top,
        width: navBox.width,
        height: navBox.height,
      };

      // Measure Hero Intro start & document-space targets (strictly capped to .page-wrap <= 1920px)
      layout.firstMediaEl = document.querySelector("#works-container .project-card:first-child .project-media");

      if (heroIntroOn && layout.heroStartRect && pageWrap) {
        const wrapRect = pageWrap.getBoundingClientRect();
        const gutter =
          parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue("--gutter")) || 24;
        const heroAtdBottom = layout.heroStartRect.top + layout.heroStartRect.height;
        const mediaTop = heroAtdBottom + 24;
        const mediaH = Math.max(340, Math.ceil(vh - mediaTop));

        layout.heroIntroMediaStart = {
          left: wrapRect.left + gutter,
          top: mediaTop,
          width: Math.max(320, wrapRect.width - gutter * 2),
          height: mediaH,
        };
        layout.heroIntroDistance = Math.round(clampVal(vh * 0.34, 260, 320));
        // Release header right as the hero image lands so ATD shrinks cleanly before meeting the headline
        layout.headerReleaseY = layout.heroIntroDistance;

        if (heroIntroSpacer) {
          heroIntroSpacer.style.height = `${layout.heroIntroDistance}px`;
        }

        if (statementText && hiSeg1 && hiSeg2) {
          const targetFontSize = parseFloat(window.getComputedStyle(statementText).fontSize) || 40;
          hiSeg1.style.fontSize = `${targetFontSize}px`;
          hiSeg2.style.fontSize = `${targetFontSize}px`;

          const startScale = clampVal(Math.min(34, wrapRect.width * 0.024) / targetFontSize, 0.55, 1.0);
          const w1 = hiSeg1.offsetWidth;
          const w2 = hiSeg2.offsetWidth;
          const lineH = hiSeg1.offsetHeight || targetFontSize;
          const gap = 0.28 * targetFontSize * startScale;
          const totalStartW = (w1 + w2) * startScale + gap;
          const startY = heroAtdBottom - lineH * startScale;
          const rightEdge = wrapRect.left + wrapRect.width - gutter;

          layout.heroIntroSeg1Start = {
            left: rightEdge - totalStartW,
            top: startY,
            scale: startScale,
          };
          layout.heroIntroSeg2Start = {
            left: rightEdge - w2 * startScale,
            top: startY,
            scale: startScale,
          };
        }

        if (stmtLine1 && stmtLine2) {
          const r1 = stmtLine1.getBoundingClientRect();
          const r2 = stmtLine2.getBoundingClientRect();
          layout.stmt1Doc = { left: r1.left, top: r1.top + scrollY };
          layout.stmt2Doc = { left: r2.left, top: r2.top + scrollY };
        }

        if (layout.firstMediaEl) {
          const fm = layout.firstMediaEl.getBoundingClientRect();
          layout.firstMediaDoc = {
            left: fm.left,
            top: fm.top + scrollY,
            width: fm.width,
            height: fm.height,
          };

          // Size the GPU overlay box ONCE to max(start, target) so scroll never mutates width/height
          const boxW = Math.max(layout.heroIntroMediaStart.width, fm.width);
          const boxH = Math.max(layout.heroIntroMediaStart.height, fm.height);
          layout.heroIntroBox = { width: boxW, height: boxH };
          heroIntroMedia.style.width = `${boxW.toFixed(1)}px`;
          heroIntroMedia.style.height = `${boxH.toFixed(1)}px`;
        }

        if (heroIntroImg) {
          if (heroIntroImg.naturalWidth > 0 && heroIntroImg.naturalHeight > 0) {
            layout.imgNatW = heroIntroImg.naturalWidth;
            layout.imgNatH = heroIntroImg.naturalHeight;
            layout.imgReady = true;
            heroIntroImg.style.width = `${layout.imgNatW}px`;
            heroIntroImg.style.height = `${layout.imgNatH}px`;
            heroIntroImg.style.objectFit = "fill";
          } else {
            layout.imgReady = false;
          }
          layout.imgPos = parseObjPos(heroIntroImg.dataset.objPos || "center 22%");
        }

        if (heroIntroVideo && heroIntroVideo.dataset.src) {
          heroIntroVideo.hidden = false;
          if (gateUnlocked && !heroIntroVideo.getAttribute("src")) {
            heroIntroVideo.src = heroIntroVideo.dataset.src;
          }
          if (heroIntroVideo.videoWidth > 0 && heroIntroVideo.videoHeight > 0) {
            layout.vidNatW = heroIntroVideo.videoWidth;
            layout.vidNatH = heroIntroVideo.videoHeight;
            layout.vidReady = true;
            heroIntroVideo.style.width = `${layout.vidNatW}px`;
            heroIntroVideo.style.height = `${layout.vidNatH}px`;
            heroIntroVideo.style.objectFit = "fill";
          }
        }
      } else {
        if (heroIntroVideo && !heroIntroVideo.paused) {
          heroIntroVideo.pause();
        }
        layout.heroIntroMediaStart = null;
        layout.heroIntroBox = null;
        layout.heroIntroSeg1Start = null;
        layout.heroIntroSeg2Start = null;
        layout.stmt1Doc = null;
        layout.stmt2Doc = null;
        layout.firstMediaDoc = null;
        layout.headerReleaseY = 0;
        if (heroIntroSpacer) heroIntroSpacer.style.height = "0px";
      }

      // Measure footer & footer ATD slot in document coordinates
      footerAtdSlot.querySelectorAll(".is-bouncing").forEach((el) => {
        el.classList.remove("is-bouncing");
        delete el.dataset.bouncing;
      });
      const fRect = footer.getBoundingClientRect();
      layout.footerDocTop = fRect.top + scrollY;
      layout.footerHeight = fRect.height || 600;

      const slotRect = footerAtdSlot.getBoundingClientRect();
      layout.footerAtdSlotDoc = {
        left: slotRect.left,
        top: slotRect.top + scrollY,
        width: slotRect.width,
        height: slotRect.height,
      };
    }

    function updateHeroIntro(scrollY) {
      const firstMedia = layout.firstMediaEl;
      if (!isHeroIntroActive() || !layout.heroIntroMediaStart || !layout.firstMediaDoc || !layout.heroIntroBox) {
        heroIntroLandingY = 0;
        if (heroIntroBackdrop) {
          heroIntroBackdrop.style.opacity = "0";
          heroIntroBackdrop.style.visibility = "hidden";
        }
        document.documentElement.style.removeProperty("--intro-bg");
        document.documentElement.style.removeProperty("--intro-ink");
        document.documentElement.style.removeProperty("--intro-cue-bg");
        if (heroIntroStatement) {
          heroIntroStatement.style.opacity = "0";
          heroIntroStatement.style.visibility = "hidden";
        }
        if (hiSeg1) {
          hiSeg1.style.opacity = "0";
          hiSeg1.style.visibility = "hidden";
        }
        if (hiSeg2) {
          hiSeg2.style.opacity = "0";
          hiSeg2.style.visibility = "hidden";
        }
        if (heroIntroMedia) {
          heroIntroMedia.style.opacity = "0";
          heroIntroMedia.style.visibility = "hidden";
        }
        if (stmtLine1) stmtLine1.style.opacity = "";
        if (stmtLine2) stmtLine2.style.opacity = "";
        if (firstMedia) firstMedia.style.opacity = "";
        return;
      }

      const dist = Math.max(1, layout.heroIntroDistance || 300);
      heroIntroLandingY = dist;
      const rawP = clampVal(scrollY / dist, 0, 1);
      const t = easeInOutCubic(rawP);

      // Dark-to-light intro fade: black bg + white inverted text -> normal white bg + black text
      const darkAmt = Math.max(0, 1 - t);
      if (heroIntroBackdrop) {
        if (darkAmt <= 0.002) {
          heroIntroBackdrop.style.opacity = "0";
          heroIntroBackdrop.style.visibility = "hidden";
        } else {
          heroIntroBackdrop.style.visibility = "visible";
          heroIntroBackdrop.style.opacity = darkAmt.toFixed(3);
        }
      }
      if (darkAmt <= 0.002) {
        document.documentElement.style.removeProperty("--intro-bg");
        document.documentElement.style.removeProperty("--intro-ink");
        document.documentElement.style.removeProperty("--intro-cue-bg");
      } else {
        const bgCh = Math.round(255 * (1 - darkAmt));
        const inkCh = Math.round(255 * darkAmt);
        const cueBg = `rgba(${bgCh}, ${bgCh}, ${bgCh}, ${(0.72 + 0.16 * (1 - darkAmt)).toFixed(3)})`;
        // Keep header transparent during the fade so the single .hero-intro-backdrop renders the exact same shade everywhere
        document.documentElement.style.setProperty("--intro-bg", "transparent");
        document.documentElement.style.setProperty("--intro-ink", `rgb(${inkCh}, ${inkCh}, ${inkCh})`);
        document.documentElement.style.setProperty("--intro-cue-bg", cueBg);
      }

      if (heroIntroStatement) {
        heroIntroStatement.style.opacity = "1";
        heroIntroStatement.style.visibility = "visible";
      }

      // Headline GPU FLIP (zero getBoundingClientRect)
      if (hiSeg1 && hiSeg2 && stmtLine1 && stmtLine2 && layout.heroIntroSeg1Start && layout.heroIntroSeg2Start && layout.stmt1Doc && layout.stmt2Doc) {
        if (rawP >= 1) {
          hiSeg1.style.opacity = "0";
          hiSeg1.style.visibility = "hidden";
          hiSeg2.style.opacity = "0";
          hiSeg2.style.visibility = "hidden";
          stmtLine1.style.opacity = "1";
          stmtLine2.style.opacity = "1";
        } else {
          const s1 = layout.heroIntroSeg1Start;
          const s2 = layout.heroIntroSeg2Start;
          const targetY1 = layout.stmt1Doc.top - scrollY;
          const targetY2 = layout.stmt2Doc.top - scrollY;

          const x1 = lerp(s1.left, layout.stmt1Doc.left, t);
          const y1 = lerp(s1.top, targetY1, t);
          const sc1 = lerp(s1.scale, 1, t);

          const x2 = lerp(s2.left, layout.stmt2Doc.left, t);
          const y2 = lerp(s2.top, targetY2, t);
          const sc2 = lerp(s2.scale, 1, t);

          hiSeg1.style.visibility = "visible";
          hiSeg1.style.opacity = "1";
          hiSeg1.style.transform = `translate3d(${x1.toFixed(2)}px, ${y1.toFixed(2)}px, 0) scale(${sc1.toFixed(5)})`;

          hiSeg2.style.visibility = "visible";
          hiSeg2.style.opacity = "1";
          hiSeg2.style.transform = `translate3d(${x2.toFixed(2)}px, ${y2.toFixed(2)}px, 0) scale(${sc2.toFixed(5)})`;

          stmtLine1.style.opacity = "0";
          stmtLine2.style.opacity = "0";
        }
      }

      // Hero Media GPU FLIP using transform + clip-path (zero width/height mutation)
      const hasIntroVideo = Boolean(heroIntroVideo && heroIntroVideo.dataset.src);
      if (rawP >= 0.99) {
        heroIntroMedia.style.opacity = "0";
        heroIntroMedia.style.visibility = "hidden";
        if (firstMedia) firstMedia.style.opacity = "1";
        if (hasIntroVideo && !heroIntroVideo.paused) {
          heroIntroVideo.pause();
        }
      } else {
        const start = layout.heroIntroMediaStart;
        const target = layout.firstMediaDoc;
        const box = layout.heroIntroBox;
        const targetViewportTop = target.top - scrollY;

        const x = lerp(start.left, target.left, t);
        const y = lerp(start.top, targetViewportTop, t);
        const curW = lerp(start.width, target.width, t);
        const curH = lerp(start.height, target.height, t);
        const rightInset = Math.max(0, box.width - curW);
        const bottomInset = Math.max(0, box.height - curH);

        heroIntroMedia.style.visibility = "visible";
        heroIntroMedia.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
        heroIntroMedia.style.clipPath = `inset(0px ${rightInset.toFixed(2)}px ${bottomInset.toFixed(2)}px 0px)`;

        // Exact GPU object-fit: cover framing inside curW x curH (unclipped natural box)
        if (heroIntroImg && layout.imgReady) {
          const natW = layout.imgNatW;
          const natH = layout.imgNatH;
          const sCur = Math.max(curW / natW, curH / natH);
          const renderedW = natW * sCur;
          const renderedH = natH * sCur;
          const tx = (curW - renderedW) * layout.imgPos.x;
          const ty = (curH - renderedH) * layout.imgPos.y;
          heroIntroImg.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${sCur.toFixed(5)})`;
        }

        if (hasIntroVideo) {
          if (gateUnlocked) {
            if (!heroIntroVideo.getAttribute("src")) {
              heroIntroVideo.src = heroIntroVideo.dataset.src;
            }
            if (heroIntroVideo.paused) {
              heroIntroVideo.play().catch(() => {});
            }
          }
          if (layout.vidReady && layout.vidNatW > 0 && layout.vidNatH > 0) {
            const vNatW = layout.vidNatW;
            const vNatH = layout.vidNatH;
            const sVid = Math.max(curW / vNatW, curH / vNatH);
            const vRenW = vNatW * sVid;
            const vRenH = vNatH * sVid;
            const vtx = (curW - vRenW) * layout.imgPos.x;
            const vty = (curH - vRenH) * layout.imgPos.y;
            heroIntroVideo.style.transform = `translate3d(${vtx.toFixed(2)}px, ${vty.toFixed(2)}px, 0) scale(${sVid.toFixed(5)})`;
          }
        }

        if (rawP < 0.92) {
          heroIntroMedia.style.opacity = "1";
          if (firstMedia) firstMedia.style.opacity = "0";
        } else {
          if (hasIntroVideo && firstMedia) {
            const tileVid = firstMedia.querySelector("video");
            if (tileVid && tileVid.readyState >= 1 && Math.abs(tileVid.currentTime - heroIntroVideo.currentTime) > 0.25) {
              try {
                tileVid.currentTime = heroIntroVideo.currentTime;
              } catch (_) {}
            }
          }
          const handoff = clampVal((rawP - 0.92) / 0.07, 0, 1);
          if (firstMedia) firstMedia.style.opacity = handoff.toFixed(3);
          heroIntroMedia.style.opacity = (1 - handoff).toFixed(3);
        }
      }
    }

    function updateAtdJourney(scrollY, dt) {
      const overlayOpen = Boolean(mobileOverlay?.classList.contains("is-open"));
      const isMobile = window.innerWidth <= 809.98;
      const heroIntroOn = isHeroIntroActive();
      const releaseY = heroIntroOn ? Math.max(0, layout.headerReleaseY || 0) : 0;

      // Hold fixed header during hero intro, then scroll it out
      if (siteHeader) {
        if (heroIntroOn) {
          if (scrollY <= releaseY) {
            siteHeader.style.transform = "translate3d(0, 0, 0)";
          } else {
            const shiftY = Math.min(scrollY - releaseY, (layout.headerHeight || 200) + 120);
            siteHeader.style.transform = `translate3d(0, -${shiftY.toFixed(2)}px, 0)`;
          }
        } else {
          siteHeader.style.transform = "";
        }
      }

      const morphDist = Math.max(1, layout.morphDistance || 220);
      const rawHeaderP = clampVal((scrollY - releaseY) / morphDist, 0, 1);
      const headerGone = scrollY - releaseY >= (layout.headerHeight || 160);
      const showMenu = isMobile || rawHeaderP >= 0.5 || headerGone || overlayOpen;

      if (menuW && showMenu !== state.menuVisible) {
        state.menuVisible = showMenu;
        menuW.classList.toggle("is-visible", showMenu);
        if (floatContact) {
          floatContact.classList.toggle("is-visible", !showMenu);
        }
        if (!showMenu) closeDesktopMenuRef?.();
      }

      if (prefersReducedMotion) {
        if (heroAtdSvg) heroAtdSvg.style.opacity = "1";
        navLogo.classList.remove("is-docking");
        navLogo.classList.toggle("is-visible", headerGone || overlayOpen);
        navLogo.style.opacity = headerGone || overlayOpen ? "1" : "0";
        navLogo.style.pointerEvents = headerGone || overlayOpen ? "auto" : "none";
        floatingAtdDock.classList.remove("is-active", "is-over-footer");
        floatingAtdDock.style.opacity = "0";
        floatingAtdDock.style.transform = "";
        footerAtdSlot.style.opacity = "1";
        footerAtdSlot.style.pointerEvents = "auto";
        return true;
      }

      // Compute rawDockP from cached document-space footer coordinates
      const vh = layout.vh || window.innerHeight || 900;
      const footerViewportTop = layout.footerDocTop - scrollY;
      const startTop = vh * 0.82;
      const endTop = vh + 24 - layout.footerHeight;
      const rawDockP = clampVal((startTop - footerViewportTop) / Math.max(1, startTop - endTop), 0, 1);

      if (Math.abs(rawDockP - state.dockP) < 0.0005 || dt <= 0) {
        state.dockP = rawDockP;
      } else {
        const dockFactor = 1 - Math.exp(-18 * dt);
        state.dockP += (rawDockP - state.dockP) * dockFactor;
        if (Math.abs(rawDockP - state.dockP) < 0.0005) state.dockP = rawDockP;
      }

      const dockP = state.dockP;
      if (dockP > 0.25) triggerFooterReveal?.();

      if (overlayOpen) {
        state.isDockingActive = false;
        if (heroAtdSvg) heroAtdSvg.style.opacity = rawHeaderP <= 0.002 ? "1" : "0";
        navLogo.classList.remove("is-docking");
        navLogo.classList.add("is-visible");
        navLogo.style.opacity = "1";
        navLogo.style.pointerEvents = "auto";
        floatingAtdDock.classList.remove("is-active", "is-over-footer");
        floatingAtdDock.style.opacity = "0";
        return true;
      }

      // Phase 3: Footer Docking (ATD flies from floating nav into #footer-atd-slot)
      if (dockP > 0.005 && layout.navRect && layout.footerAtdSlotDoc) {
        if (heroAtdSvg) heroAtdSvg.style.opacity = "0";
        if (!state.isDockingActive) {
          state.isDockingActive = true;
          navLogo.classList.add("is-docking");
          navLogo.classList.remove("is-expanded", "is-visible");
        }
        navLogo.style.opacity = "0";
        navLogo.style.pointerEvents = "none";

        if (dockP >= 0.99) {
          floatingAtdDock.classList.remove("is-active", "is-over-footer");
          floatingAtdDock.style.opacity = "0";
          floatingAtdDock.style.transform = "";
          footerAtdSlot.style.opacity = "1";
          footerAtdSlot.style.pointerEvents = "auto";
          return Math.abs(rawDockP - dockP) < 0.0005;
        }

        const startRect = layout.navRect;
        const target = layout.footerAtdSlotDoc;
        const targetViewportTop = target.top - scrollY;
        const easedP = easeInOutCubic(dockP);

        const x = lerp(startRect.left, target.left, easedP);
        const y = lerp(startRect.top, targetViewportTop, easedP);
        const scaleX = lerp(startRect.width / DOCK_BASE_W, target.width / DOCK_BASE_W, easedP);
        const scaleY = lerp(startRect.height / DOCK_BASE_H, target.height / DOCK_BASE_H, easedP);

        floatingAtdDock.classList.add("is-active");
        floatingAtdDock.classList.toggle("is-over-footer", dockP >= 0.88);
        floatingAtdDock.style.transform = `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0) scale(${scaleX.toFixed(5)}, ${scaleY.toFixed(5)})`;

        if (dockP < 0.92) {
          footerAtdSlot.style.opacity = "0";
          footerAtdSlot.style.pointerEvents = "none";
          floatingAtdDock.style.opacity = "1";
        } else if (dockP < 0.96) {
          const slotAlpha = clampVal((dockP - 0.92) / 0.04, 0, 1);
          footerAtdSlot.style.opacity = slotAlpha.toFixed(3);
          footerAtdSlot.style.pointerEvents = "none";
          floatingAtdDock.style.opacity = "1";
        } else {
          const dockAlpha = 1 - clampVal((dockP - 0.96) / 0.03, 0, 1);
          footerAtdSlot.style.opacity = "1";
          footerAtdSlot.style.pointerEvents = "none";
          floatingAtdDock.style.opacity = dockAlpha.toFixed(3);
        }

        return Math.abs(rawDockP - dockP) < 0.0005;
      }

      // Not in footer-docking phase
      state.isDockingActive = false;
      navLogo.classList.remove("is-docking");
      footerAtdSlot.style.opacity = "0";
      footerAtdSlot.style.pointerEvents = "none";

      // Phase 0: Resting inside .site-header
      if (rawHeaderP <= 0.002) {
        if (heroAtdSvg) heroAtdSvg.style.opacity = "1";
        floatingAtdDock.classList.remove("is-active", "is-over-footer");
        floatingAtdDock.style.opacity = "0";
        floatingAtdDock.style.transform = "";
        navLogo.classList.remove("is-visible", "is-expanded");
        navLogo.style.opacity = "0";
        navLogo.style.pointerEvents = "none";
        return Math.abs(rawDockP - dockP) < 0.0005;
      }

      // Phase 1: Morph from .site-header into top-left floating nav
      if (rawHeaderP < 0.995 && layout.heroStartRect && layout.navRect) {
        if (heroAtdSvg) heroAtdSvg.style.opacity = "0";
        navLogo.classList.remove("is-visible", "is-expanded");
        navLogo.style.opacity = "0";
        navLogo.style.pointerEvents = "none";

        // Smooth S-curve (ease-in-out) for position + perceptual exponential curve for logo scale
        const t = easeInOutCubic(rawHeaderP);
        const sRatio = t;
        const x = lerp(layout.heroStartRect.left, layout.navRect.left, t);
        const y = lerp(layout.heroStartRect.top, layout.navRect.top, t);
        let scaleX = 1;
        let scaleY = 1;
        if (layout.heroStartRect.width > 0 && layout.heroStartRect.height > 0) {
          const w = layout.heroStartRect.width * Math.pow(layout.navRect.width / layout.heroStartRect.width, sRatio);
          const h = layout.heroStartRect.height * Math.pow(layout.navRect.height / layout.heroStartRect.height, sRatio);
          scaleX = w / DOCK_BASE_W;
          scaleY = h / DOCK_BASE_H;
        }

        floatingAtdDock.classList.add("is-active");
        floatingAtdDock.classList.remove("is-over-footer");
        floatingAtdDock.style.opacity = "1";
        floatingAtdDock.style.transform = `translate3d(${x.toFixed(3)}px, ${y.toFixed(3)}px, 0) scale(${scaleX.toFixed(5)}, ${scaleY.toFixed(5)})`;
        return Math.abs(rawDockP - dockP) < 0.0005;
      }

      // Phase 2: Compact interactive ATD in top-left floating nav
      if (heroAtdSvg) heroAtdSvg.style.opacity = "0";
      floatingAtdDock.classList.remove("is-active", "is-over-footer");
      floatingAtdDock.style.opacity = "0";
      floatingAtdDock.style.transform = "";
      navLogo.classList.add("is-visible");
      navLogo.style.opacity = "1";
      navLogo.style.pointerEvents = "auto";

      return Math.abs(rawDockP - dockP) < 0.0005;
    }

    function updateAll(scrollY, dt) {
      updateHeroIntro(scrollY);
      const settled = updateAtdJourney(scrollY, dt);
      if (!settled && !state.dockRaf) {
        state.lastTime = performance.now();
        state.dockRaf = requestAnimationFrame(dockStep);
      }
    }

    function dockStep(now) {
      state.dockRaf = null;
      const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
      state.lastTime = now;
      const y = window.scrollY || 0;
      updateHeroIntro(y);
      const settled = updateAtdJourney(y, dt);
      if (!settled) {
        state.dockRaf = requestAnimationFrame(dockStep);
      }
    }

    let scrollTicking = false;
    function onNativeScroll() {
      if (smoothScrollTicking || scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        scrollTicking = false;
        updateAll(window.scrollY || 0, 0.016);
      });
    }

    let remeasureScheduled = false;
    function scheduleRemeasure() {
      if (remeasureScheduled) return;
      remeasureScheduled = true;
      requestAnimationFrame(() => {
        remeasureScheduled = false;
        measureLayout();
        updateAll(window.scrollY || 0, 0);
      });
    }

    updateHeroAndAtd = updateAll;
    remeasureHeroAndAtd = scheduleRemeasure;

    window.addEventListener("scroll", onNativeScroll, { passive: true });
    window.addEventListener("resize", scheduleRemeasure, { passive: true });

    if (heroIntroImg) {
      if (heroIntroImg.complete && heroIntroImg.naturalWidth > 0) {
        layout.imgNatW = heroIntroImg.naturalWidth;
        layout.imgNatH = heroIntroImg.naturalHeight;
      }
      heroIntroImg.addEventListener("load", scheduleRemeasure);
    }

    if (heroIntroVideo) {
      const onVidReady = () => {
        if (heroIntroVideo.videoWidth > 0 && heroIntroVideo.videoHeight > 0) {
          layout.vidNatW = heroIntroVideo.videoWidth;
          layout.vidNatH = heroIntroVideo.videoHeight;
          layout.vidReady = true;
          heroIntroVideo.classList.add("is-ready");
          scheduleRemeasure();
        }
      };
      heroIntroVideo.addEventListener("loadedmetadata", onVidReady);
      heroIntroVideo.addEventListener("loadeddata", onVidReady);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleRemeasure).catch(() => {});
    }

    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(scheduleRemeasure);
      ro.observe(document.body);
    }

    measureLayout();
    updateAll(window.scrollY || 0, 0);
  }

  observeLazyParallax();
  observeLazyVideos();
  bindLazyHoverImages();
  initSeparators();
  initFloatingNav();
  initStatementFooter();
  initHeroIntroAndAtdJourney();
  initScrollParallaxes();
  initScrollCueAndProgress();
  initProgressiveBottomBlur();
  initSmoothScroll();
})();
