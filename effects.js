/* Effets des pages publiques : apparition au defilement, compteurs, bandeau defilant, carrousel
   des chiens (donnees vivantes), visionneuse de photos, barre de progression.

   Principe de securite : une ancienne version du site cachait du contenu tant qu'un
   IntersectionObserver ne l'avait pas "revele", et des photos restaient invisibles chez certains
   visiteurs mobiles. Ici le controle est un simple test de position (getBoundingClientRect),
   relance au defilement, au redimensionnement ET par un minuteur, et chaque element ne reste
   cache que le temps d'arriver dans l'ecran. Sans mouvement (prefers-reduced-motion), rien n'est
   cache du tout. */

(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const viewH = () => root.clientHeight || window.innerHeight || 800;

  /* ---------- Surveillance de position ---------- */

  const watched = [];

  const watch = (el, run, line) => {
    watched.push({ el, run, line: line == null ? 0.92 : line });
  };

  let queued = false;

  const check = () => {
    queued = false;
    if (!watched.length) return;
    const h = viewH();
    let n = 0;
    for (let i = 0; i < watched.length; ) {
      const w = watched[i];
      if (!w.el.isConnected) {
        watched.splice(i, 1);
        continue;
      }
      if (w.el.getBoundingClientRect().top < h * w.line) {
        watched.splice(i, 1);
        try { w.run(n++); } catch (e) { /* un effet qui plante ne doit jamais cacher du contenu */ }
      } else {
        i++;
      }
    }
  };

  const queueCheck = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(check);
  };

  /* ---------- Barre de progression ---------- */

  const bar = doc.createElement('div');
  bar.className = 'fx-progress';
  bar.setAttribute('aria-hidden', 'true');
  doc.body.appendChild(bar);

  let progQueued = false;
  const updateProgress = () => {
    progQueued = false;
    const max = root.scrollHeight - viewH();
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')';
  };
  const queueProgress = () => {
    if (progQueued) return;
    progQueued = true;
    requestAnimationFrame(updateProgress);
  };

  window.addEventListener('scroll', () => { queueCheck(); queueProgress(); }, { passive: true });
  window.addEventListener('resize', () => { queueCheck(); queueProgress(); });
  window.addEventListener('load', () => { queueCheck(); queueProgress(); });
  window.addEventListener('pageshow', () => { queueCheck(); queueProgress(); });
  doc.addEventListener('visibilitychange', queueCheck);
  // Filet de securite : si les evenements de defilement n'arrivent pas (navigateurs integres),
  // la position est quand meme controlee regulierement.
  setInterval(() => { check(); updateProgress(); }, 600);
  updateProgress();

  /* ---------- Apparition au defilement ---------- */

  const reveal = (el, n) => {
    el.style.setProperty('--fx-d', Math.min(n, 5) * 0.09 + 's');
    el.classList.add('is-in');
    // Une fois l'animation finie, on retire les classes d'apparition pour rendre la main aux
    // survols de la feuille de style (is-in reste : il pilote encore le surlignage).
    setTimeout(() => {
      el.classList.remove('fx-in', 'fx-wipe');
      el.style.removeProperty('--fx-d');
    }, 1900);
  };

  const REVEAL = [
    '.hv2-head', '.hv2-tile', '.hv2-card', '.hv2-fact', '.hv2-story-text', '.hv2-story-photo',
    '.hv2-gallery figure', '.hv2-more', '.hv2-find .contact-location', '.hv2-find .map-frame',
    '.hv2-cta', '.fx-step', '.fx-dogs-top', '.fx-dogs-cta',
    '.hm-act', '.hm-card', '.hm-news-top', '.hm-news-card', '.hm-faq details', '.hm-final-card',
    '.who-we-are', '.feature-split-text', '.feature-split-media', '.support-item',
    '.fundraiser-box', '.form-card', '.contact-method', '.section-intro', '.fade-in',
  ].join(',');

  const setupReveal = (scope) => {
    if (reduce) return;
    const all = Array.from((scope || doc).querySelectorAll(REVEAL));
    const set = new Set(all);
    all
      .filter((el) => {
        // Les elements d'une section encore cachee (carrousel des chiens) attendent qu'elle
        // s'affiche : ils seront traites a ce moment-la.
        if (el.closest('[hidden]')) return false;
        // Un element deja dans un autre element anime ne s'anime pas une deuxieme fois.
        for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false;
        return !el.classList.contains('fx-in') && !el.classList.contains('fx-wipe');
      })
      .forEach((el) => {
        el.classList.add(el.matches('.hv2-story-photo') ? 'fx-wipe' : 'fx-in');
        watch(el, (n) => reveal(el, n));
      });

    (scope || doc).querySelectorAll('.fx-steps').forEach((el) => {
      if (el.classList.contains('fx-draw')) return;
      el.classList.add('fx-draw');
      watch(el, () => el.classList.add('is-in'), 0.8);
    });
  };

  /* ---------- Compteurs ---------- */

  const formatNumber = (value, decimals) =>
    value.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  const setupCounter = (el) => {
    const target = parseFloat(String(el.dataset.count).replace(',', '.'));
    if (!isFinite(target)) return;
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const suffix = el.dataset.suffix || '';
    const finalText = formatNumber(target, decimals) + suffix;
    if (reduce) {
      el.textContent = finalText;
      return;
    }
    el.textContent = formatNumber(0, decimals) + suffix;
    watch(el, () => {
      const start = performance.now();
      const duration = 1500;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = formatNumber(target * eased, decimals) + suffix;
        if (t < 1) requestAnimationFrame(tick);
        else el.textContent = finalText;
      };
      requestAnimationFrame(tick);
    }, 0.95);
  };

  /* ---------- Bandeau defilant ---------- */

  const setupMarquee = () => {
    doc.querySelectorAll('.fx-marquee').forEach((marquee) => {
      const track = marquee.querySelector('.fx-marquee-track');
      const set = marquee.querySelector('.fx-marquee-set');
      if (!track || !set) return;
      // 4 copies : la boucle (-50 %) ne montre jamais de vide, meme sur grand ecran.
      for (let i = 0; i < 3; i++) {
        const clone = set.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        track.appendChild(clone);
      }
      marquee.classList.add('is-ready');
    });
  };

  /* ---------- Visionneuse de photos ---------- */

  const ICON_X = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M6 6l12 12M18 6L6 18'/></svg>";
  const ICON_L = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M15 5l-7 7 7 7'/></svg>";
  const ICON_R = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M9 5l7 7-7 7'/></svg>";

  let lb = null;
  let lbItems = [];
  let lbIndex = 0;
  let lbOpener = null;

  const buildLightbox = () => {
    lb = doc.createElement('div');
    lb.className = 'fx-lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Photo agrandie');
    lb.innerHTML =
      '<button type="button" class="fx-lb-btn fx-lb-close" aria-label="Fermer">' + ICON_X + '</button>' +
      '<button type="button" class="fx-lb-btn fx-lb-prev" aria-label="Photo précédente">' + ICON_L + '</button>' +
      '<button type="button" class="fx-lb-btn fx-lb-next" aria-label="Photo suivante">' + ICON_R + '</button>' +
      '<figure><img alt=""><figcaption></figcaption></figure>';
    doc.body.appendChild(lb);

    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.tagName === 'FIGURE') closeLightbox();
    });
    lb.querySelector('.fx-lb-close').addEventListener('click', closeLightbox);
    lb.querySelector('.fx-lb-prev').addEventListener('click', () => showPhoto(lbIndex - 1));
    lb.querySelector('.fx-lb-next').addEventListener('click', () => showPhoto(lbIndex + 1));

    let startX = null;
    lb.addEventListener('pointerdown', (e) => { startX = e.clientX; });
    lb.addEventListener('pointerup', (e) => {
      if (startX == null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 60) showPhoto(lbIndex + (dx < 0 ? 1 : -1));
    });

    doc.addEventListener('keydown', (e) => {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') showPhoto(lbIndex - 1);
      else if (e.key === 'ArrowRight') showPhoto(lbIndex + 1);
      else if (e.key === 'Tab') {
        // Le focus reste dans la visionneuse tant qu'elle est ouverte.
        const btns = Array.from(lb.querySelectorAll('button')).filter((b) => b.offsetParent !== null);
        if (!btns.length) return;
        const first = btns[0];
        const last = btns[btns.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  };

  const showPhoto = (i) => {
    if (!lbItems.length) return;
    lbIndex = (i + lbItems.length) % lbItems.length;
    const item = lbItems[lbIndex];
    const img = lb.querySelector('img');
    img.src = item.src;
    img.alt = item.alt || '';
    lb.querySelector('figcaption').textContent = item.caption || '';
    const multi = lbItems.length > 1;
    lb.querySelector('.fx-lb-prev').hidden = !multi;
    lb.querySelector('.fx-lb-next').hidden = !multi;
  };

  function closeLightbox() {
    if (!lb) return;
    lb.classList.remove('is-open');
    root.classList.remove('fx-lock');
    if (lbOpener && lbOpener.focus) lbOpener.focus();
  }

  const openLightbox = (items, index, opener) => {
    if (!lb) buildLightbox();
    lbItems = items;
    lbOpener = opener || null;
    showPhoto(index);
    lb.classList.add('is-open');
    root.classList.add('fx-lock');
    lb.querySelector('.fx-lb-close').focus();
  };

  const setupGallery = () => {
    doc.querySelectorAll('.hv2-gallery').forEach((gallery) => {
      const figures = Array.from(gallery.querySelectorAll('figure'));
      const items = figures.map((fig) => {
        const img = fig.querySelector('img');
        const cap = fig.querySelector('figcaption');
        return { src: img ? img.currentSrc || img.src : '', alt: img ? img.alt : '', caption: cap ? cap.textContent : '' };
      });
      figures.forEach((fig, i) => {
        fig.tabIndex = 0;
        fig.setAttribute('role', 'button');
        fig.setAttribute('aria-label', 'Agrandir la photo : ' + (items[i].caption || items[i].alt));
        const open = () => openLightbox(items, i, fig);
        fig.addEventListener('click', open);
        fig.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
          }
        });
      });
    });
  };

  /* ---------- Carrousel des chiens (donnees vivantes) ---------- */

  const STATUS_LABELS = {
    adoption: "À l'adoption",
    accueil: "Cherche une famille d'accueil",
    bientot: "Bientôt à l'adoption",
  };
  const STATUS_ORDER = { adoption: 0, accueil: 1, bientot: 2 };

  const makeDogCard = (dog) => {
    const a = doc.createElement('a');
    a.className = 'fx-dog fx-in';
    a.href = 'nos-chiens.html#chien-' + encodeURIComponent(dog.id);
    a.draggable = false;

    const photo = doc.createElement('span');
    photo.className = 'fx-dog-photo';
    const img = doc.createElement('img');
    img.loading = 'lazy';
    img.draggable = false;
    img.alt = dog.name + ", chien de l'association";
    if (dog.image_url) {
      img.src = dog.image_url;
    } else {
      img.src = 'images/chien-silhouette.jpg';
      img.className = 'is-empty';
      img.alt = '';
    }
    photo.appendChild(img);
    const badge = doc.createElement('span');
    badge.className = 'fx-dog-status';
    badge.textContent = STATUS_LABELS[dog.status] || '';
    if (badge.textContent) photo.appendChild(badge);

    const body = doc.createElement('span');
    body.className = 'fx-dog-body';
    const name = doc.createElement('span');
    name.className = 'fx-dog-name';
    name.textContent = dog.name;
    const meta = doc.createElement('span');
    meta.className = 'fx-dog-meta';
    meta.textContent = [dog.sexe, dog.age].filter(Boolean).join(' · ');
    const more = doc.createElement('span');
    more.className = 'fx-dog-more';
    more.textContent = 'Faire connaissance';
    body.appendChild(name);
    if (meta.textContent) body.appendChild(meta);
    body.appendChild(more);

    a.appendChild(photo);
    a.appendChild(body);
    return a;
  };

  const setupDragScroll = (track) => {
    let down = false;
    let moved = false;
    let startX = 0;
    let startLeft = 0;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) {
        moved = true;
        track.classList.add('is-dragging');
      }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    const end = () => {
      if (!down) return;
      down = false;
      if (moved) {
        // Retire le mode glisse apres le clic eventuel, pour ne pas ouvrir une fiche par erreur.
        setTimeout(() => track.classList.remove('is-dragging'), 0);
      }
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    track.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    }, true);
  };

  const setupDogs = () => {
    const section = doc.getElementById('fx-dogs');
    if (!section || !window.fetch) return;

    fetch('/api/dogs')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('api'))))
      .then((data) => {
        const dogs = ((data && data.dogs) || []).slice();
        if (!dogs.length) return;
        dogs.sort((a, b) => (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3));

        const track = section.querySelector('.fx-dogs-track');
        dogs.forEach((dog) => track.appendChild(makeDogCard(dog)));

        const waiting = dogs.filter((d) => d.status === 'adoption' || d.status === 'accueil').length;
        const countEl = section.querySelector('.fx-count');
        const label = section.querySelector('.fx-count-label');
        if (countEl && label) {
          if (waiting > 0) {
            countEl.dataset.count = String(waiting);
            countEl.textContent = String(waiting);
            label.textContent = waiting > 1 ? ' chiens attendent une famille en ce moment.' : ' chien attend une famille en ce moment.';
          } else {
            countEl.textContent = '';
            label.textContent = 'Faites connaissance avec ceux qui arrivent bientôt.';
          }
        }

        // Pastille du hero : meme chiffre que le carrousel, affichee seulement si les donnees sont la.
        const chip = doc.querySelector('.hm-live');
        if (chip && waiting > 0) {
          chip.querySelector('b').textContent = String(waiting);
          chip.querySelector('.hm-live-label').textContent = waiting > 1 ? 'chiens attendent une famille' : 'chien attend une famille';
          chip.hidden = false;
        }

        section.hidden = false;

        if (!reduce) {
          track.querySelectorAll('.fx-dog').forEach((card) => watch(card, (n) => reveal(card, n), 0.98));
        } else {
          track.querySelectorAll('.fx-dog').forEach((card) => card.classList.remove('fx-in'));
        }
        if (countEl && countEl.dataset.count) setupCounter(countEl);
        setupReveal(section);
        queueCheck();

        // Fleches et glisse.
        const prev = section.querySelector('.fx-dogs-prev');
        const next = section.querySelector('.fx-dogs-next');
        const update = () => {
          const max = track.scrollWidth - track.clientWidth;
          const overflow = max > 4;
          if (prev) { prev.disabled = track.scrollLeft <= 2; prev.parentElement.hidden = !overflow; }
          if (next) next.disabled = track.scrollLeft >= max - 2;
        };
        const step = (dir) => {
          const card = track.querySelector('.fx-dog');
          const gap = parseFloat(getComputedStyle(track).columnGap) || 16;
          const w = card ? card.getBoundingClientRect().width + gap : 280;
          track.scrollBy({ left: dir * w * 1.5, behavior: reduce ? 'auto' : 'smooth' });
        };
        if (prev) prev.addEventListener('click', () => step(-1));
        if (next) next.addEventListener('click', () => step(1));
        track.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        setupDragScroll(track);
        update();
        requestAnimationFrame(update);
      })
      .catch(() => { /* pas de reseau ou API absente : la section reste simplement cachee */ });
  };

  /* ---------- Dernieres nouvelles (donnees vivantes) ---------- */

  const excerpt = (text, max) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const space = cut.lastIndexOf(' ');
    return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.!?-]+$/, '') + '…';
  };

  const makeNewsCard = (post) => {
    const a = doc.createElement('a');
    a.className = 'hm-news-card';
    a.href = 'actualites.html';

    if (post.image_url) {
      const photo = doc.createElement('span');
      photo.className = 'hm-news-photo';
      const img = doc.createElement('img');
      img.src = post.image_url;
      img.alt = '';
      img.loading = 'lazy';
      photo.appendChild(img);
      a.appendChild(photo);
    }

    const body = doc.createElement('span');
    body.className = 'hm-news-body';

    const when = post.created_at ? new Date(post.created_at) : null;
    if (when && !isNaN(when)) {
      const date = doc.createElement('span');
      date.className = 'hm-news-date';
      date.textContent = when.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      body.appendChild(date);
    }

    const title = doc.createElement('span');
    title.className = 'hm-news-title';
    title.style.display = 'block';
    title.textContent = post.title || '';
    body.appendChild(title);

    const text = doc.createElement('span');
    text.className = 'hm-news-text';
    text.textContent = excerpt(post.content, 190);
    body.appendChild(text);

    const more = doc.createElement('span');
    more.className = 'hv2-card-more';
    more.textContent = 'Lire la suite';
    body.appendChild(more);

    a.appendChild(body);
    return a;
  };

  const setupNews = () => {
    const section = doc.getElementById('hm-news');
    if (!section || !window.fetch) return;
    fetch('/api/blog-posts')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('api'))))
      .then((data) => {
        const posts = ((data && data.posts) || [])
          .slice()
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .slice(0, 3);
        if (!posts.length) return;
        const grid = section.querySelector('.hm-news-grid');
        grid.dataset.count = String(posts.length);
        posts.forEach((post) => grid.appendChild(makeNewsCard(post)));
        section.hidden = false;
        setupReveal(section);
        queueCheck();
      })
      .catch(() => { /* pas de reseau : la section reste cachee */ });
  };

  /* ---------- Demarrage ---------- */

  const start = () => {
    setupMarquee();
    setupGallery();
    setupNews();
    doc.querySelectorAll('[data-count]').forEach((el) => {
      if (el.closest('#fx-dogs')) return; // le compteur des chiens demarre apres le chargement des donnees
      setupCounter(el);
    });
    setupReveal();
    setupDogs();
    queueCheck();
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})();
