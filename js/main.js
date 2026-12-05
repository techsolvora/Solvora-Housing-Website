/* Solvora — main.js
   Vanilla, dependency-free. Every feature is an isolated init function that
   exits quietly if its markup is absent, and is wrapped so one failure can't
   break the others. */
(() => {
  'use strict';

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const mq = (query) => {
    const m = window.matchMedia ? window.matchMedia(query) : null;
    return {
      get matches() { return m ? m.matches : false; },
      onChange(fn) {
        if (!m) return;
        if (m.addEventListener) m.addEventListener('change', fn);
        else if (m.addListener) m.addListener(fn);
      }
    };
  };

  const reduceMotion = mq('(prefers-reduced-motion: reduce)');
  const isMobileNav = mq('(max-width: 980px)');
  const isStackedHero = mq('(max-width: 1100px)');
  const hasIO = 'IntersectionObserver' in window;

  const isEditable = (el) =>
    !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

  /* ---------- header state + gentle hero parallax ---------- */
  function initHeader() {
    const header = $('[data-header]');
    if (!header) return;
    const heroImg = $('.hero-media img');
    let ticking = false;

    const update = () => {
      ticking = false;
      const y = window.scrollY || window.pageYOffset || 0;
      header.classList.toggle('is-solid', y > 24);
      if (heroImg && !reduceMotion.matches && !isStackedHero.matches && y < window.innerHeight * 1.2) {
        heroImg.style.setProperty('--py', Math.min(y * 0.1, 48).toFixed(1) + 'px');
      }
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  /* ---------- mobile navigation ---------- */
  function initNav() {
    const nav = $('[data-nav]');
    const btn = $('#menuBtn');
    if (!nav || !btn) return;

    // Everything outside the header becomes inert while the overlay is open.
    const behind = [$('.skip'), $('main'), $('.site-footer')].filter(Boolean);
    let isOpen = false;

    const setOpen = (open, { restoreFocus = false } = {}) => {
      if (open === isOpen) return;
      isOpen = open;
      nav.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.classList.toggle('lock', open);
      behind.forEach((el) => { el.inert = open; });
      if (open) {
        const first = $('a', nav);
        if (first) first.focus();
      } else if (restoreFocus) {
        btn.focus();
      }
    };

    btn.addEventListener('click', () => setOpen(!isOpen));
    $$('a', nav).forEach((a) => a.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) setOpen(false, { restoreFocus: true });
    });
    isMobileNav.onChange(() => { if (!isMobileNav.matches) setOpen(false); });
  }

  /* ---------- active nav link ---------- */
  function initActiveLinks() {
    if (!hasIO) return;
    const links = $$('[data-nav] a[href^="#"]');
    const sections = links
      .map((a) => $(a.getAttribute('href')))
      .filter((el) => el && el.tagName === 'SECTION');
    if (!links.length || !sections.length) return;

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((a) => {
          if (a.getAttribute('href') === '#' + entry.target.id) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => io.observe(s));
  }

  /* ---------- reveal on scroll ---------- */
  function initReveal() {
    $$('[data-stagger]').forEach((group) => {
      Array.from(group.children).forEach((child, i) => {
        child.classList.add('rv');
        child.style.transitionDelay = i * 90 + 'ms';
      });
    });
    const items = $$('.rv');
    if (!items.length) return;

    const show = (el) => el.classList.add('on');
    if (!hasIO || reduceMotion.matches) { items.forEach(show); return; }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        show(entry.target);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12 });
    items.forEach((el) => io.observe(el));
  }

  /* ---------- tabs (WAI-ARIA tabs pattern) ---------- */
  let selectTab = () => {};
  function initTabs() {
    const list = $('[data-tablist]');
    if (!list) return;
    const tabs = $$('[role="tab"]', list);
    const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
    if (!tabs.length || panels.some((p) => !p)) return;

    selectTab = (index, { focus = false } = {}) => {
      tabs.forEach((tab, i) => {
        const on = i === index;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        panels[i].hidden = !on;
      });
      if (focus) tabs[index].focus();
    };

    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectTab(i));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next === null) return;
        e.preventDefault();
        selectTab(next, { focus: true });
      });
    });

    const syncOrientation = () =>
      list.setAttribute('aria-orientation', isMobileNav.matches ? 'horizontal' : 'vertical');
    syncOrientation();
    isMobileNav.onChange(syncOrientation);

    // Hero highlight cards jump to the matching tab.
    $$('[data-tab]').forEach((a) => {
      a.addEventListener('click', () => {
        const i = Number(a.dataset.tab);
        if (Number.isInteger(i) && i >= 0 && i < tabs.length) selectTab(i);
      });
    });
  }

  /* ---------- showcase filter ---------- */
  function initFilter() {
    const group = $('[data-filter-group]');
    const tiles = $$('.tile');
    if (!group || !tiles.length) return;
    const buttons = $$('button[data-f]', group);
    const status = $('#filterStatus');

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.f;
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        let shown = 0;
        tiles.forEach((tile) => {
          const match = f === 'all' || tile.dataset.c === f;
          tile.hidden = !match;
          if (match) shown += 1;
        });
        if (status) status.textContent = `Showing ${shown} ${shown === 1 ? 'project' : 'projects'}${f === 'all' ? '' : ' in ' + btn.textContent.trim()}.`;
      });
    });
  }

  /* ---------- pricing toggle ---------- */
  function initPricing() {
    const sw = $('#bill');
    if (!sw) return;
    const status = $('#pricingStatus');
    const monthlyLabel = $('#billMonthly');
    const yearlyLabel = $('#billYearly');
    const prices = $$('[data-monthly][data-yearly]');

    const render = (yearly) => {
      sw.setAttribute('aria-checked', String(yearly));
      prices.forEach((el) => { el.textContent = yearly ? el.dataset.yearly : el.dataset.monthly; });
      if (monthlyLabel) monthlyLabel.classList.toggle('is-on', !yearly);
      if (yearlyLabel) yearlyLabel.classList.toggle('is-on', yearly);
    };

    sw.addEventListener('click', () => {
      const yearly = sw.getAttribute('aria-checked') !== 'true';
      render(yearly);
      if (status) status.textContent = yearly ? 'Showing yearly prices, 20% lower.' : 'Showing monthly prices.';
    });

    // Plan buttons pre-select the contact form topic.
    const topic = $('#topic');
    $$('[data-plan]').forEach((a) => {
      a.addEventListener('click', () => {
        if (!topic) return;
        const has = Array.from(topic.options).some((o) => o.value === a.dataset.plan);
        if (has) topic.value = a.dataset.plan;
      });
    });
  }

  /* ---------- contact form ---------- */
  function initForm() {
    const form = $('#form');
    if (!form) return;
    const status = $('#status');
    const submit = $('button[type="submit"]', form);
    const fields = $$('input[required], textarea[required]', form);
    let attempted = false;

    const setStatus = (msg, isError = false) => {
      if (!status) return;
      status.textContent = msg;
      status.classList.toggle('is-error', isError);
    };

    const validate = (field) => {
      const bad = !field.checkValidity();
      const msg = document.getElementById(field.getAttribute('aria-describedby') || '');
      field.setAttribute('aria-invalid', String(bad));
      if (msg) msg.textContent = bad ? (field.dataset.err || field.validationMessage) : '';
      return !bad;
    };

    fields.forEach((field) => {
      field.addEventListener('blur', () => { if (attempted) validate(field); });
      field.addEventListener('input', () => {
        if (attempted || field.getAttribute('aria-invalid') === 'true') validate(field);
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      attempted = true;
      setStatus('');

      let firstBad = null;
      fields.forEach((f) => { if (!validate(f) && !firstBad) firstBad = f; });
      if (firstBad) { firstBad.focus(); return; }

      const data = new FormData(form);
      const firstName = String(data.get('name') || '').trim().split(/\s+/)[0];
      const done = () => {
        setStatus(`Thanks${firstName ? ', ' + firstName : ''}. We’ll reply within one business day.`);
        form.reset();
        attempted = false;
        fields.forEach((f) => f.removeAttribute('aria-invalid'));
      };

      // Honeypot: bots fill the hidden field; pretend success and send nothing.
      if (data.get('website')) { done(); return; }

      const endpoint = (form.dataset.endpoint || '').trim();
      if (!endpoint) { done(); return; } // demo mode until an endpoint is configured

      if (submit) submit.disabled = true;
      setStatus('Sending…');
      try {
        const res = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        done();
      } catch (err) {
        console.error('[solvora] form:', err);
        setStatus('Sorry, your message could not be sent. Please try again or email us directly.', true);
      } finally {
        if (submit) submit.disabled = false;
      }
    });
  }

  /* ---------- search dialog ---------- */
  function initSearch() {
    const btn = $('#searchBtn');
    const dlg = $('#search');
    const input = $('#q');
    if (!btn) return;
    if (!dlg || !input || typeof dlg.showModal !== 'function') { btn.hidden = true; return; }

    const items = $$('#results li');
    const empty = $('#none');
    const status = $('#searchStatus');
    const visibleLinks = () => items.filter((li) => !li.hidden).map((li) => $('a', li)).filter(Boolean);

    const filter = () => {
      const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let count = 0;
      items.forEach((li) => {
        const hay = (li.textContent + ' ' + (li.dataset.k || '')).toLowerCase();
        const match = terms.every((t) => hay.includes(t));
        li.hidden = !match;
        if (match) count += 1;
      });
      if (empty) empty.hidden = count > 0;
      if (status) status.textContent = count ? `${count} ${count === 1 ? 'result' : 'results'}` : 'No results';
    };

    const open = () => {
      if (dlg.open) return;
      input.value = '';
      filter();
      document.body.classList.add('lock');
      dlg.showModal();
      input.focus();
    };
    const close = () => { if (dlg.open) dlg.close(); };

    btn.addEventListener('click', open);
    const closeBtn = $('#searchClose');
    if (closeBtn) closeBtn.addEventListener('click', close);
    dlg.addEventListener('close', () => document.body.classList.remove('lock'));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    $$('#results a').forEach((a) => a.addEventListener('click', close));
    input.addEventListener('input', filter);

    // Keyboard: Enter opens the first match; arrows move through results.
    dlg.addEventListener('keydown', (e) => {
      const links = visibleLinks();
      if (!links.length) return;
      const idx = links.indexOf(document.activeElement);
      if (e.key === 'Enter' && document.activeElement === input) {
        e.preventDefault();
        links[0].click();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        links[idx < 0 ? 0 : Math.min(idx + 1, links.length - 1)].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (idx <= 0) input.focus(); else links[idx - 1].focus();
      }
    });

    // "/" opens search from anywhere that isn't a text field.
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (isEditable(document.activeElement) || dlg.open) return;
      e.preventDefault();
      open();
    });
  }

  /* ---------- misc ---------- */
  function initYear() {
    const year = String(new Date().getFullYear());
    $$('[data-year]').forEach((el) => { el.textContent = year; });
  }

  /* ---------- boot ---------- */
  const modules = [initHeader, initNav, initActiveLinks, initReveal, initTabs, initFilter, initPricing, initForm, initSearch, initYear];
  const run = () => modules.forEach((fn) => {
    try { fn(); } catch (err) { console.error('[solvora] ' + fn.name + ' failed:', err); }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
