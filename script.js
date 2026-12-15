const PROJECTS = {
  "peau-nue": {
    title: "Peau Nue",
    category: "Portrait",
    images: ["assets/images/peau-nue-1.jpg", "assets/images/peau-nue-2.jpg"],
    description:
      "Intimate natural-light portrait study exploring skin, stillness, and unretouched presence in a Parisian apartment."
  },
  "masse-blanche": {
    title: "Masse Blanche",
    category: "Architecture",
    images: ["assets/images/masse-blanche-1.jpg", "assets/images/masse-blanche-2.jpg"],
    description:
      "Minimalist architectural study capturing sculptural concrete volumes, sharp daylight geometry, and quiet negative space."
  },
  "bleu-sature": {
    title: "Bleu Saturé",
    category: "Commercial",
    images: ["assets/images/bleu-sature-1.jpg", "assets/images/bleu-sature-2.jpg"],
    description:
      "Campaign commission built around deep cobalt tones, crisp studio lighting, and tactile product framing."
  },
  "noir-saison": {
    title: "Noir Saison",
    category: "Fashion",
    images: ["assets/images/noir-saison-1.jpg", "assets/images/noir-saison-2.jpg"],
    description:
      "Autumn/Winter editorial series focused on tailored wool silhouettes, movement, and monochrome contrast."
  },
  "rouge-absolu": {
    title: "Rouge Absolu",
    category: "Fashion",
    images: ["assets/images/rouge-absolu-1.jpg", "assets/images/rouge-absolu-2.jpg"],
    description:
      "High-contrast fashion lookbook centered on saturated crimson fabrics and direct, unapologetic framing."
  },
  "terrain-neutre": {
    title: "Terrain Neutre",
    category: "Fashion",
    images: ["assets/images/terrain-neutre-1.jpg", "assets/images/terrain-neutre-2.jpg"],
    description:
      "Location editorial shot across muted stone landscapes, balancing earth-toned garments with overcast sky."
  }
};

// Mobile Menu Toggle
const menuToggle = document.querySelector(".menu-toggle");
const mobileMenu = document.getElementById("mobile-menu");
const mobileLinks = document.querySelectorAll(".mobile-link");

function setMenuOpen(open) {
  menuToggle.setAttribute("aria-expanded", String(open));
  mobileMenu.setAttribute("aria-hidden", String(!open));
  mobileMenu.classList.toggle("is-open", open);
  document.body.style.overflow = open ? "hidden" : "";
}

menuToggle?.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  setMenuOpen(!isOpen);
});

mobileLinks.forEach((link) => {
  link.addEventListener("click", () => setMenuOpen(false));
});

// Category Filter
const filterBtns = document.querySelectorAll(".filter-btn");
const projectCards = document.querySelectorAll(".project-card");
const worksCount = document.getElementById("works-count");

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const filter = btn.dataset.filter;
    filterBtns.forEach((b) => {
      b.classList.toggle("is-active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });

    let visible = 0;
    projectCards.forEach((card) => {
      const match = filter === "all" || card.dataset.category === filter;
      card.classList.toggle("is-hidden", !match);
      if (match) visible += 1;
    });

    if (worksCount) {
      worksCount.textContent = `${String(visible).padStart(2, "0")} SERIES`;
    }
  });
});

// About "MORE INFOS" Toggle
const moreInfosBtn = document.getElementById("more-infos-btn");
const aboutExtra = document.getElementById("about-extra");

moreInfosBtn?.addEventListener("click", () => {
  const expanded = moreInfosBtn.getAttribute("aria-expanded") === "true";
  moreInfosBtn.setAttribute("aria-expanded", String(!expanded));
  moreInfosBtn.textContent = expanded ? "MORE INFOS" : "LESS INFOS";
  aboutExtra.hidden = expanded;
});

// Services Accordion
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

// Project Lightbox Modal
const modal = document.getElementById("project-modal");
const modalTitle = document.getElementById("modal-title");
const modalCategory = document.getElementById("modal-category");
const modalGallery = document.getElementById("modal-gallery");
const modalDescription = document.getElementById("modal-description");

function openProjectModal(key) {
  const data = PROJECTS[key];
  if (!data || !modal) return;

  modalTitle.textContent = data.title;
  modalCategory.textContent = data.category;
  modalDescription.textContent = data.description;
  modalGallery.innerHTML = data.images
    .map((src, idx) => `<img src="${src}" alt="${data.title} frame ${idx + 1}" />`)
    .join("");

  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}

function closeProjectModal() {
  if (!modal) return;
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

projectCards.forEach((card) => {
  card.addEventListener("click", () => openProjectModal(card.dataset.project));
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openProjectModal(card.dataset.project);
    }
  });
});

modal?.querySelectorAll("[data-close-modal]").forEach((el) => {
  el.addEventListener("click", closeProjectModal);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal?.classList.contains("is-open")) {
    closeProjectModal();
  }
});
