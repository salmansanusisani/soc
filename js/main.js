import { initSkull } from './skull3d.js';
import { initToothExplorer } from './tooth3d.js';

const $ = (selector, context = document) => context.querySelector(selector);
const $$ = (selector, context = document) => Array.from(context.querySelectorAll(selector));
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const BUSINESS_WHATSAPP = '2348055588663';

/* ==========================================================================
   1. 3D — SKULL HERO
   ========================================================================== */
const skullStage = $('#skull-stage');
const skullApi = initSkull($('#skull-canvas'), skullStage);
const viewButtons = $$('.view-btn');
const blueprintBtn = $('#blueprint-toggle');
const zoomBtn = $('#skull-zoom-toggle');
const zoomLabel = $('#skull-zoom-label');

viewButtons.forEach((button) => {
  button.addEventListener('click', () => {
    viewButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    if (blueprintBtn) blueprintBtn.setAttribute('aria-pressed', 'false');
    skullApi.setView(button.dataset.view);
  });
});

blueprintBtn?.addEventListener('click', () => {
  const on = blueprintBtn.getAttribute('aria-pressed') !== 'true';
  blueprintBtn.setAttribute('aria-pressed', String(on));
  skullApi.setBlueprint(on);
});

zoomBtn?.addEventListener('click', () => {
  skullStage?.dispatchEvent(new CustomEvent('toggle-zoom'));
});
skullStage?.addEventListener('skullzoom', (event) => {
  const zoomed = Boolean(event.detail && event.detail.zoomed);
  zoomBtn?.setAttribute('aria-pressed', String(zoomed));
  if (zoomLabel) zoomLabel.textContent = zoomed ? 'Zoom out' : 'Focus teeth';
});

/* ==========================================================================
   2. 3D — TOOTH ANATOMY (lazy)
   ========================================================================== */
const toothStage = $('#tooth-stage');
const toothCanvas = $('#tooth-canvas');
const layerTabs = $$('.layer-tab');
const layerPanels = $$('[data-layer-panel]');
const layerReadout = $('#layer-readout');
const layerTablist = $('.layer-tabs');

const LAYER_LABELS = { enamel: 'ENAMEL', dentin: 'DENTIN', pulp: 'PULP', xray: 'X-RAY' };
let toothApi = { setLayer() {} };
let toothReady = false;
let pendingLayer = 'enamel';

const setToothLayer = (name) => {
  if (!LAYER_LABELS[name]) return;
  pendingLayer = name;
  layerTabs.forEach((tab) => {
    const active = tab.dataset.layer === name;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  layerPanels.forEach((panel) => {
    const active = panel.dataset.layerPanel === name;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });
  if (layerReadout) layerReadout.textContent = LAYER_LABELS[name];
  if (toothReady) toothApi.setLayer(name);
};

const initTooth = () => {
  if (toothReady || !toothStage || !toothCanvas) return;
  toothReady = true;
  const api = initToothExplorer(toothCanvas, toothStage);
  if (api) {
    toothApi = api;
    api.setLayer(pendingLayer);
  }
};

if (toothStage && 'IntersectionObserver' in window) {
  const toothObserver = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        initTooth();
        toothObserver.disconnect();
      }
    },
    { rootMargin: '360px 0px' }
  );
  toothObserver.observe(toothStage);
} else {
  initTooth();
}

layerTabs.forEach((tab) => {
  tab.addEventListener('click', () => setToothLayer(tab.dataset.layer));
});

layerTablist?.addEventListener('keydown', (event) => {
  const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  event.preventDefault();
  const currentIndex = layerTabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  let nextIndex = currentIndex;
  if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % layerTabs.length;
  if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + layerTabs.length) % layerTabs.length;
  if (event.key === 'Home') nextIndex = 0;
  if (event.key === 'End') nextIndex = layerTabs.length - 1;
  const nextTab = layerTabs[nextIndex];
  if (nextTab) {
    setToothLayer(nextTab.dataset.layer);
    nextTab.focus();
  }
});

setToothLayer('enamel');

/* ==========================================================================
   3. HEADER, MOBILE NAV, SCROLL
   ========================================================================== */
const header = $('#site-header');
const menuToggle = $('.menu-toggle');
const mobileNav = $('#mobile-nav');
let lastScroll = 0;

const updateHeader = () => {
  const y = window.scrollY || window.pageYOffset;
  header?.classList.toggle('is-scrolled', y > 14);
  lastScroll = y;
};
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

const setMenu = (open) => {
  if (!menuToggle || !mobileNav) return;
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  mobileNav.classList.toggle('is-open', open);
  mobileNav.setAttribute('aria-hidden', String(!open));
  document.body.classList.toggle('no-scroll', open);
};

menuToggle?.addEventListener('click', () => {
  setMenu(menuToggle.getAttribute('aria-expanded') !== 'true');
});

$$('a', mobileNav).forEach((link) => {
  link.addEventListener('click', () => setMenu(false));
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && mobileNav?.classList.contains('is-open')) {
    setMenu(false);
    menuToggle?.focus();
  }
});

window.addEventListener('resize', () => {
  if (window.innerWidth > 1024 && mobileNav?.classList.contains('is-open')) setMenu(false);
});

/* ==========================================================================
   4. REVEAL ON SCROLL
   ========================================================================== */
const revealEls = $$('[data-reveal]');

if (reduceMotion()) {
  revealEls.forEach((el) => el.classList.add('is-visible'));
} else {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting);
      visible.forEach((entry, index) => {
        entry.target.style.setProperty('--reveal-delay', `${Math.min(index * 70, 280)}ms`);
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -5% 0px' }
  );
  revealEls.forEach((el) => revealObserver.observe(el));
}

/* ==========================================================================
   5. COUNT-UP FACTS
   ========================================================================== */
const counters = $$('[data-count]');
const counted = new Set();

const formatNumber = (value, decimals) =>
  value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

const runCounter = (el) => {
  if (counted.has(el)) return;
  counted.add(el);
  const target = parseFloat(el.dataset.count || '0');
  const decimals = parseInt(el.dataset.decimals || '0', 10);

  if (reduceMotion()) {
    el.textContent = formatNumber(target, decimals);
    return;
  }

  const duration = 1500;
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 4);
    el.textContent = formatNumber(target * eased, decimals);
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = formatNumber(target, decimals);
  };
  requestAnimationFrame(step);
};

if (counters.length) {
  if (reduceMotion()) {
    counters.forEach(runCounter);
  } else {
    const counterObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            runCounter(entry.target);
            counterObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.55 }
    );
    counters.forEach((el) => counterObserver.observe(el));
  }
}

/* ==========================================================================
   6. TREATMENT → BOOKING
   ========================================================================== */
const serviceSelect = $('#f-service');
const bookingSection = $('#book');
const nameInput = $('#f-name');

$$('[data-service]').forEach((button) => {
  button.addEventListener('click', () => {
    const service = button.dataset.service;
    if (serviceSelect && service) {
      const match = Array.from(serviceSelect.options).find((option) => option.value === service);
      if (match) serviceSelect.value = service;
    }
    bookingSection?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    window.setTimeout(() => {
      nameInput?.focus({ preventScroll: true });
    }, 650);
  });
});

/* ==========================================================================
   7. FAQ — one open at a time
   ========================================================================== */
const faqItems = $$('.faq-item');
faqItems.forEach((item) => {
  item.addEventListener('toggle', () => {
    if (!item.open) return;
    faqItems.forEach((other) => {
      if (other !== item) other.open = false;
    });
  });
});

/* ==========================================================================
   8. BOOKING FORM
   ========================================================================== */
const form = $('#booking-form');
const successPanel = $('#booking-success');
const successName = $('#success-name');
const successSummary = $('#success-summary');
const whatsappLink = $('#whatsapp-link');
const bookAgain = $('#book-again');
const formError = $('#form-error');
const dateInput = $('#f-date');
const consentInput = $('#f-consent');
const phoneInput = $('#f-phone');
const emailInput = $('#f-email');

const todayISO = () => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
};

if (dateInput) {
  dateInput.min = todayISO();
  const nextYear = new Date();
  nextYear.setFullYear(nextYear.getFullYear() + 1);
  dateInput.max = `${nextYear.getFullYear()}-${String(nextYear.getMonth() + 1).padStart(2, '0')}-${String(nextYear.getDate()).padStart(2, '0')}`;
}

const setFieldError = (field, message) => {
  if (!field) return;
  const error = $(`#err-${field.id.replace('f-', '')}`);
  field.setAttribute('aria-invalid', message ? 'true' : 'false');
  if (error) error.textContent = message || '';
};

const clearFieldError = (field) => setFieldError(field, '');

[ $('#f-name'), phoneInput, emailInput, serviceSelect, dateInput, consentInput ].forEach((field) => {
  field?.addEventListener('input', () => clearFieldError(field));
  field?.addEventListener('change', () => clearFieldError(field));
});

const validateForm = () => {
  let firstInvalid = null;
  const mark = (field, message) => {
    setFieldError(field, message);
    if (message && !firstInvalid) firstInvalid = field;
  };

  const name = $('#f-name');
  const phone = phoneInput;
  const email = emailInput;
  const service = serviceSelect;
  const date = dateInput;
  const consent = consentInput;

  mark(name, name.value.trim().length < 2 ? 'Please enter your full name.' : '');

  const digits = phone.value.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    mark(phone, 'Enter a valid phone number, e.g. 0805 558 8663.');
  } else {
    mark(phone, '');
  }

  if (email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
    mark(email, 'Enter a valid email address or leave it blank.');
  } else {
    mark(email, '');
  }

  mark(service, service.value ? '' : 'Choose a service.');
  mark(date, !date.value ? 'Choose a preferred date.' : (date.value < todayISO() ? 'Choose a date from today onwards.' : ''));
  mark(consent, consent.checked ? '' : 'Please agree to be contacted about this request.');

  if (formError) {
    formError.hidden = !firstInvalid;
    formError.textContent = firstInvalid ? 'Please check the highlighted fields and try again.' : '';
  }

  if (firstInvalid) {
    firstInvalid.focus({ preventScroll: false });
    return false;
  }
  return true;
};

const prettyDate = (value) => {
  if (!value) return '';
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const addSummaryRow = (label, value) => {
  if (!successSummary) return;
  const row = document.createElement('div');
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = label;
  dd.textContent = value;
  row.append(dt, dd);
  successSummary.append(row);
};

const saveRequest = (data) => {
  try {
    const key = 'sahahu_bookings';
    const existing = JSON.parse(localStorage.getItem(key) || '[]');
    const list = Array.isArray(existing) ? existing : [];
    list.push({ ...data, createdAt: new Date().toISOString() });
    localStorage.setItem(key, JSON.stringify(list.slice(-50)));
  } catch (err) {
    /* localStorage can be unavailable — the request summary still works. */
  }
};

form?.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!validateForm()) return;

  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const phone = String(data.get('phone') || '').trim();
  const email = String(data.get('email') || '').trim();
  const service = String(data.get('service') || '').trim();
  const date = String(data.get('date') || '').trim();
  const time = String(data.get('time') || 'Morning').trim();
  const notes = String(data.get('notes') || '').trim();

  saveRequest({ name, phone, email, service, date, time, notes });

  const message = [
    'Hello Sahahu Oral Diagnostics, I would like to request an appointment.',
    '',
    `Name: ${name}`,
    `Phone: ${phone}`,
    email ? `Email: ${email}` : '',
    `Service: ${service}`,
    `Preferred date: ${prettyDate(date)}`,
    `Preferred time: ${time}`,
    notes ? `Notes: ${notes}` : '',
    '',
    'Please confirm a time that works. Thank you.',
  ].filter(Boolean).join('\n');

  if (whatsappLink) {
    whatsappLink.href = `https://wa.me/${BUSINESS_WHATSAPP}?text=${encodeURIComponent(message)}`;
  }

  if (successName) successName.textContent = name.split(/\s+/)[0] || 'friend';
  if (successSummary) {
    successSummary.textContent = '';
    addSummaryRow('Service', service);
    addSummaryRow('Date', prettyDate(date));
    addSummaryRow('Time', time);
    addSummaryRow('Phone', phone);
  }

  form.hidden = true;
  if (successPanel) {
    successPanel.hidden = false;
    const heading = $('h3', successPanel);
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
});

bookAgain?.addEventListener('click', () => {
  form?.reset();
  if (dateInput) dateInput.min = todayISO();
  [ $('#f-name'), phoneInput, emailInput, serviceSelect, dateInput, consentInput ].forEach(clearFieldError);
  if (formError) {
    formError.hidden = true;
    formError.textContent = '';
  }
  if (successPanel) successPanel.hidden = true;
  if (form) form.hidden = false;
  nameInput?.focus();
});

/* ==========================================================================
   9. YEAR
   ========================================================================== */
const yearEl = $('#year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());
