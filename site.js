/* Dogcytocin et Racines : comportements des pages publiques (refonte complete).
   script.js reste charge a cote : il gere les formulaires, la liste des chiens, le livre d'or et
   les actualites (memes identifiants qu'avant). Ici : menu mobile accessible, apparition au
   defilement, compteurs, carrousel et nouvelles de l'accueil, visionneuse de photos.

   Securite d'affichage : un element n'est cache (classe .reveal) que si ce script tourne, et il
   reapparait des qu'il approche de l'ecran. Le controle de position est relance au defilement,
   au redimensionnement ET par un minuteur, sans dependre d'IntersectionObserver. */

(() => {
  'use strict';

  const doc = document;
  const root = doc.documentElement;
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const viewH = () => root.clientHeight || window.innerHeight || 800;

  /* ---------- Menu mobile ---------- */

  const setupNav = () => {
    const header = doc.querySelector('.site-header');
    const toggle = doc.querySelector('.nav-toggle');
    const links = doc.getElementById('nav-links');
    if (!header || !toggle || !links) return;

    const setHeaderHeight = () => root.style.setProperty('--header-h', header.getBoundingClientRect().bottom + 'px');
    setHeaderHeight();
    window.addEventListener('resize', setHeaderHeight);
    window.addEventListener('scroll', () => { if (links.classList.contains('open')) setHeaderHeight(); }, { passive: true });

    const label = toggle.querySelector('.nav-toggle-label');

    // script.js bascule deja la classe .open au clic : on synchronise l'etat accessible ensuite.
    const sync = () => {
      const open = links.classList.contains('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (label) label.textContent = open ? 'Fermer' : 'Menu';
      root.classList.toggle('nav-lock', open);
      if (open) setHeaderHeight();
    };
    toggle.addEventListener('click', () => setTimeout(sync, 0));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) setTimeout(sync, 0); });
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && links.classList.contains('open')) {
        links.classList.remove('open');
        sync();
        toggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1300 && links.classList.contains('open')) {
        links.classList.remove('open');
        sync();
      }
    });
  };

  /* ---------- Surveillance de position ---------- */

  const watched = [];
  const watch = (el, run, line) => watched.push({ el, run, line: line == null ? 0.9 : line });

  let queued = false;
  const check = () => {
    queued = false;
    if (!watched.length) return;
    const h = viewH();
    let n = 0;
    for (let i = 0; i < watched.length; ) {
      const w = watched[i];
      if (!w.el.isConnected) { watched.splice(i, 1); continue; }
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

  window.addEventListener('scroll', queueCheck, { passive: true });
  window.addEventListener('resize', queueCheck);
  window.addEventListener('load', queueCheck);
  window.addEventListener('pageshow', queueCheck);
  doc.addEventListener('visibilitychange', queueCheck);
  setInterval(check, 600);

  /* ---------- Apparition au defilement ---------- */

  const reveal = (el, n) => {
    el.style.setProperty('--d', Math.min(n, 5) * 0.08 + 's');
    el.classList.add('is-in');
    setTimeout(() => el.style.removeProperty('--d'), 1600);
  };

  const setupReveal = (scope) => {
    if (reduce) return;
    (scope || doc).querySelectorAll('[data-reveal]').forEach((el) => {
      if (el.classList.contains('reveal') || el.closest('[hidden]')) return;
      el.classList.add('reveal');
      watch(el, (n) => reveal(el, n));
    });
    (scope || doc).querySelectorAll('[data-steps]').forEach((el) => {
      if (el.classList.contains('is-armed')) return;
      el.classList.add('is-armed');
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
    if (reduce) { el.textContent = finalText; return; }
    el.textContent = formatNumber(0, decimals) + suffix;
    watch(el, () => {
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / 1400);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = formatNumber(target * eased, decimals) + suffix;
        if (t < 1) requestAnimationFrame(tick);
        else el.textContent = finalText;
      };
      requestAnimationFrame(tick);
    }, 0.95);
  };

  /* ---------- Visionneuse de photos ---------- */

  const ICON_X = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M6 6l12 12M18 6L6 18'/></svg>";
  const ICON_L = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M15 5l-7 7 7 7'/></svg>";
  const ICON_R = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M9 5l7 7-7 7'/></svg>";

  let lb = null;
  let lbItems = [];
  let lbIndex = 0;
  let lbOpener = null;

  const showPhoto = (i) => {
    if (!lbItems.length) return;
    lbIndex = (i + lbItems.length) % lbItems.length;
    const item = lbItems[lbIndex];
    const img = lb.querySelector('img');
    img.src = item.src;
    img.alt = item.alt || '';
    lb.querySelector('figcaption').textContent = item.caption || '';
    const multi = lbItems.length > 1;
    lb.querySelector('.lb-prev').hidden = !multi;
    lb.querySelector('.lb-next').hidden = !multi;
  };

  function closeLightbox() {
    if (!lb) return;
    lb.classList.remove('is-open');
    root.classList.remove('lb-lock');
    if (lbOpener && lbOpener.focus) lbOpener.focus();
  }

  const buildLightbox = () => {
    lb = doc.createElement('div');
    lb.className = 'lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Photo agrandie');
    lb.innerHTML =
      '<button type="button" class="lb-btn lb-close" aria-label="Fermer">' + ICON_X + '</button>' +
      '<button type="button" class="lb-btn lb-prev" aria-label="Photo précédente">' + ICON_L + '</button>' +
      '<button type="button" class="lb-btn lb-next" aria-label="Photo suivante">' + ICON_R + '</button>' +
      '<figure><img alt=""><figcaption></figcaption></figure>';
    doc.body.appendChild(lb);

    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.tagName === 'FIGURE') closeLightbox(); });
    lb.querySelector('.lb-close').addEventListener('click', closeLightbox);
    lb.querySelector('.lb-prev').addEventListener('click', () => showPhoto(lbIndex - 1));
    lb.querySelector('.lb-next').addEventListener('click', () => showPhoto(lbIndex + 1));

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
        const btns = Array.from(lb.querySelectorAll('button')).filter((b) => !b.hidden);
        if (!btns.length) return;
        const first = btns[0];
        const last = btns[btns.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  };

  const openLightbox = (items, index, opener) => {
    if (!lb) buildLightbox();
    lbItems = items;
    lbOpener = opener || null;
    showPhoto(index);
    lb.classList.add('is-open');
    root.classList.add('lb-lock');
    lb.querySelector('.lb-close').focus();
  };

  const setupGalleries = () => {
    doc.querySelectorAll('[data-gallery]').forEach((gallery) => {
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
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
        });
      });
    });
  };

  /* ---------- Carrousel des chiens (accueil, donnees vivantes) ---------- */

  const STATUS = {
    adoption: { label: "À l'adoption", cls: '' },
    accueil: { label: "Cherche une famille d'accueil", cls: 'is-accueil' },
    bientot: { label: "Bientôt à l'adoption", cls: 'is-bientot' },
  };
  const STATUS_ORDER = { adoption: 0, accueil: 1, bientot: 2 };

  const makeDogTile = (dog) => {
    const a = doc.createElement('a');
    a.className = 'dog-tile';
    a.href = 'nos-chiens.html#chien-' + encodeURIComponent(dog.id);
    a.draggable = false;

    const photo = doc.createElement('span');
    photo.className = 'dog-tile-photo';
    const img = doc.createElement('img');
    img.loading = 'lazy';
    img.draggable = false;
    if (dog.image_url) {
      img.src = dog.image_url;
      img.alt = dog.name + ", chien de l'association";
    } else {
      img.src = 'images/chien-silhouette.jpg';
      img.alt = '';
      img.className = 'is-empty';
    }
    photo.appendChild(img);
    const st = STATUS[dog.status];
    if (st) {
      const tag = doc.createElement('span');
      tag.className = 'status-tag ' + st.cls;
      tag.textContent = st.label;
      photo.appendChild(tag);
    }

    const body = doc.createElement('span');
    body.className = 'dog-tile-body';
    const name = doc.createElement('span');
    name.className = 'dog-tile-name';
    name.textContent = dog.name;
    body.appendChild(name);
    const metaText = [dog.sexe, dog.age].filter(Boolean).join(' · ');
    if (metaText) {
      const meta = doc.createElement('span');
      meta.className = 'dog-tile-meta';
      meta.textContent = metaText;
      body.appendChild(meta);
    }
    const more = doc.createElement('span');
    more.className = 'dog-tile-more';
    more.textContent = 'Faire connaissance';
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
      if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('is-dragging'); }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    const end = () => {
      if (!down) return;
      down = false;
      if (moved) setTimeout(() => track.classList.remove('is-dragging'), 0);
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    track.addEventListener('click', (e) => {
      if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
    }, true);
  };

  // Fleches et glisse a la souris pour tout carrousel [data-rail] (chiens, photos du terrain).
  const setupRailControls = (track) => {
    if (!track || track.dataset.railReady) return;
    track.dataset.railReady = '1';
    const section = track.closest('section') || doc;
    const prev = section.querySelector('.rail-prev');
    const next = section.querySelector('.rail-next');
    const nav = section.querySelector('.rail-nav');
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      if (nav) nav.hidden = max <= 4;
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max - 2;
    };
    const step = (dir) => {
      const card = track.firstElementChild;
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
    setTimeout(update, 300);
    window.addEventListener('load', update);
  };

  const setupRail = () => {
    const section = doc.getElementById('rail-section');
    if (!section || !window.fetch) return;

    fetch('/api/dogs')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('api'))))
      .then((data) => {
        const dogs = ((data && data.dogs) || []).slice();
        if (!dogs.length) return;
        dogs.sort((a, b) => (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3));

        const track = section.querySelector('.rail');
        // Les photos de secours (affichees si l'API ne repond pas) laissent la place aux vrais chiens.
        track.textContent = '';
        dogs.forEach((dog) => track.appendChild(makeDogTile(dog)));
        track.scrollLeft = 0;
        setTimeout(() => track.dispatchEvent(new Event('scroll')), 50);

        const waiting = dogs.filter((d) => d.status === 'adoption' || d.status === 'accueil').length;
        const countEl = section.querySelector('.rail-count');
        if (countEl) {
          countEl.textContent = waiting > 0
            ? (waiting > 1 ? waiting + ' chiens attendent une famille en ce moment.' : '1 chien attend une famille en ce moment.')
            : 'Faites connaissance avec ceux qui arrivent bientôt.';
        }

        // Bloc "en direct" du haut de page : nombre de chiens et petites photos rondes.
        const statNum = doc.querySelector('.bento-num');
        const statText = doc.querySelector('.bento-stat-text');
        const avatars = doc.querySelector('.bento-avatars');
        if (statNum && waiting > 0) {
          statNum.textContent = String(waiting);
          statNum.hidden = false;
          if (statText) statText.textContent = waiting > 1 ? 'chiens attendent une famille' : 'chien attend une famille';
        }
        if (avatars && !avatars.children.length) {
          dogs.filter((d) => d.image_url).slice(0, 4).forEach((d) => {
            const im = doc.createElement('img');
            im.src = d.image_url;
            im.alt = '';
            im.loading = 'lazy';
            avatars.appendChild(im);
          });
        }

        const tag = doc.querySelector('.live-tag');
        if (tag && waiting > 0) {
          tag.querySelector('b').textContent = String(waiting);
          tag.querySelector('.live-label').textContent = waiting > 1 ? 'chiens attendent une famille' : 'chien attend une famille';
          tag.hidden = false;
        }

        section.hidden = false;
        setupReveal(section);
        queueCheck();
        setupRailControls(track);
      })
      .catch(() => { /* pas de reseau ou API absente : la section reste cachee */ });
  };

  /* ---------- Dernieres nouvelles (accueil, donnees vivantes) ---------- */

  const excerpt = (text, max) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const space = cut.lastIndexOf(' ');
    return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.!?-]+$/, '') + '…';
  };

  const makeNewsCard = (post) => {
    const a = doc.createElement('a');
    a.className = 'news-card';
    a.href = 'actualites.html';
    if (post.image_url) {
      const photo = doc.createElement('span');
      photo.className = 'news-photo';
      const img = doc.createElement('img');
      img.src = post.image_url;
      img.alt = '';
      img.loading = 'lazy';
      photo.appendChild(img);
      a.appendChild(photo);
    }
    const body = doc.createElement('span');
    body.className = 'news-body';
    const when = post.created_at ? new Date(post.created_at) : null;
    if (when && !isNaN(when)) {
      const date = doc.createElement('span');
      date.className = 'news-date';
      date.textContent = when.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
      body.appendChild(date);
    }
    const title = doc.createElement('span');
    title.className = 'news-title';
    title.textContent = post.title || '';
    body.appendChild(title);
    const text = doc.createElement('span');
    text.className = 'news-text';
    text.textContent = excerpt(post.content, 190);
    body.appendChild(text);
    const more = doc.createElement('span');
    more.className = 'link-arrow';
    more.textContent = 'Lire la suite';
    body.appendChild(more);
    a.appendChild(body);
    return a;
  };

  const setupNews = () => {
    const section = doc.getElementById('news-section');
    if (!section || !window.fetch) return;
    fetch('/api/blog-posts')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('api'))))
      .then((data) => {
        const posts = ((data && data.posts) || [])
          .slice()
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .slice(0, 3);
        if (!posts.length) return;
        const grid = section.querySelector('.news-grid');
        grid.dataset.count = String(posts.length);
        posts.forEach((post) => {
          const card = makeNewsCard(post);
          card.setAttribute('data-reveal', '');
          grid.appendChild(card);
        });
        section.hidden = false;
        setupReveal(section);
        queueCheck();
      })
      .catch(() => { /* pas de reseau : la section reste cachee */ });
  };

  /* ---------- Boutique de Noel : quantites et message WhatsApp ---------- */

  // Sans JavaScript, le bouton WhatsApp envoie un message simple ; avec, il liste les articles choisis.
  const setupShop = () => {
    const shop = doc.querySelector('[data-shop]');
    if (!shop) return;
    const send = shop.querySelector('[data-order-send]');
    const lines = shop.querySelector('[data-order-lines]');
    const empty = shop.querySelector('[data-order-empty]');
    const sum = shop.querySelector('[data-order-sum]');
    const total = shop.querySelector('[data-order-total]');
    const asso = shop.querySelector('[data-order-asso]');
    if (!send || !lines || !empty || !sum || !total || !asso) return;

    const base = send.getAttribute('href').split('?')[0];
    const euro = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')) + ' €';
    const items = Array.from(shop.querySelectorAll('[data-product]')).map((el) => ({
      el,
      name: el.dataset.product,
      price: Number(el.dataset.price),
      asso: Number(el.dataset.asso),
      qty: 0,
      box: el.querySelector('.qty'),
    })).filter((it) => it.box && it.price > 0);

    const render = () => {
      const chosen = items.filter((it) => it.qty > 0);
      let sumPrice = 0;
      let sumAsso = 0;
      lines.textContent = '';
      chosen.forEach((it) => {
        sumPrice += it.qty * it.price;
        sumAsso += it.qty * it.asso;
        const li = doc.createElement('li');
        const label = doc.createElement('span');
        label.textContent = it.qty + ' × ' + it.name;
        const amount = doc.createElement('span');
        amount.textContent = euro(it.qty * it.price);
        li.append(label, amount);
        lines.append(li);
      });
      sumPrice = Math.round(sumPrice * 100) / 100;
      sumAsso = Math.round(sumAsso * 100) / 100;
      lines.hidden = !chosen.length;
      sum.hidden = !chosen.length;
      empty.hidden = !!chosen.length;
      total.textContent = euro(sumPrice);
      asso.textContent = 'dont ' + euro(sumAsso) + ' pour les chiens';

      items.forEach((it) => {
        it.box.querySelector('.qty-value').textContent = String(it.qty);
        const minus = it.box.querySelector('[data-step="-1"]');
        if (minus) minus.disabled = it.qty === 0;
      });

      const msg = chosen.length
        ? 'Bonjour ! Je voudrais commander à la boutique de Noël :\n' +
          chosen.map((it) => '- ' + it.qty + ' × ' + it.name + ' (' + euro(it.qty * it.price) + ')').join('\n') +
          '\nTotal : ' + euro(sumPrice) + '\nMerci !'
        : 'Bonjour ! Je voudrais commander à la boutique de Noël.';
      send.setAttribute('href', base + '?text=' + encodeURIComponent(msg));
    };

    items.forEach((it) => {
      it.box.hidden = false;
      it.box.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-step]');
        if (!btn || btn.disabled) return;
        it.qty = Math.max(0, Math.min(50, it.qty + Number(btn.dataset.step)));
        render();
      });
    });
    render();
  };

  /* ---------- Demarrage ---------- */

  const start = () => {
    setupNav();
    setupGalleries();
    doc.querySelectorAll('[data-count]').forEach(setupCounter);
    doc.querySelectorAll('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
    setupReveal();
    doc.querySelectorAll('[data-rail]').forEach((track) => {
      if (!track.closest('[hidden]')) setupRailControls(track);
    });
    setupRail();
    setupNews();
    setupShop();
    queueCheck();
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
})();
