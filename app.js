import { CalendarStorage, isAvailable, loadProgress, saveProgress, reportError } from './storage.js';
import { motif, setupDialog, showDoor, setupAtmosphere, lockedFeedback, doorBurst } from './ui.js';

const storage = new CalendarStorage();
const grid = document.querySelector('#calendar-grid');
const status = document.querySelector('#app-status');
const dialog = setupDialog();
let calendar;
let opened = new Set();
let lastOpenedDay = null;
let animating = false;
const LOCK_ICON = '<svg class="lock-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path class="lock-shackle" d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
setupAtmosphere(status);
dialog.addEventListener('close', () => {
  // Aktualisierungen ersetzen Buttons; Fokus auf das aktuelle Element zurückgeben.
  if (lastOpenedDay) grid.querySelector(`[data-day="${lastOpenedDay}"]`)?.focus();
});

function render() {
  const now = new Date();
  document.querySelector('#current-date').textContent = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }).format(now);
  document.querySelector('#season-label').textContent = `ADVENT ${calendar.year}`;
  const before = now < new Date(calendar.year, 11, 1);
  document.querySelector('#availability-note').textContent = before ? `Vorfreude zählt: Wir starten am 1. Dezember ${calendar.year}.` : 'Eine kleine Überraschung nach der anderen.';
  document.querySelector('#progress-label').textContent = `${opened.size} von 24 Türchen geöffnet`;
  document.querySelector('#progress').value = opened.size;
  const activeDay = document.activeElement?.dataset.day;
  grid.replaceChildren();
  for (const day of calendar.order) {
    const door = calendar.doors.find(item => item.day === day);
    const available = isAvailable(door, calendar.year, now);
    const today = now.getFullYear() === calendar.year && now.getMonth() === 11 && now.getDate() === door.day;
    const visited = opened.has(door.day);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.day = door.day;
    button.className = `door ${door.theme}${available ? ' available' : ' locked'}${today ? ' today' : ''}${visited ? ' visited' : ''}`;
    button.setAttribute('aria-disabled', String(!available));
    button.setAttribute('aria-label', `Türchen ${door.day}${today ? ', heute' : ''}, ${available ? visited ? 'bereits angesehen' : 'verfügbar' : 'verschlossen'}`);
    const state = today ? 'HEUTE' : visited && available ? 'ANGESEHEN' : available ? 'ENTDECKEN' : door.release === 'locked' ? 'GESPERRT' : `AB ${door.day}. DEZ.`;
    button.innerHTML = `<span class="door-inside" aria-hidden="true"><span class="door-inside-light"></span><span class="door-inside-star">✦</span></span><span class="door-leaf"><span class="door-top"><span class="door-day">${String(door.day).padStart(2, '0')}</span><span class="door-indicator" aria-hidden="true">${visited && available ? '✓' : available ? '✧' : LOCK_ICON}</span></span><span class="door-motif">${motif(door.day)}</span><span class="door-bottom">${state}<span aria-hidden="true">${available ? '↗' : '—'}</span></span></span>`;
    button.addEventListener('click', () => {
      if (animating) return;
      const clickNow = new Date();
      if (!isAvailable(door, calendar.year, clickNow)) {
        const daysLeft = Math.ceil((new Date(calendar.year, 11, door.day) - clickNow) / 86400000);
        const hint = door.release === 'locked' ? 'Noch nicht freigegeben' : daysLeft <= 1 ? 'Nur noch 1 Tag Geduld!' : `Noch ${daysLeft} Tage Geduld`;
        lockedFeedback(button, hint);
        status.textContent = door.release === 'locked' ? `Türchen ${door.day} ist von der Lehrkraft noch nicht freigegeben.` : `Ein bisschen Vorfreude: Türchen ${door.day} öffnet am ${door.day}. Dezember ${calendar.year}.`;
        status.classList.remove('error');
        return;
      }
      const first = !opened.has(door.day);
      lastOpenedDay = door.day;
      const reveal = () => {
        showDoor(dialog, door, { celebration: first, revisit: !first, today });
        if (first) {
          const next = new Set(opened).add(door.day);
          try {
            saveProgress(calendar.year, next);
            opened = next;
            render();
          } catch (error) { reportError(status, error); }
        }
      };
      if (reducedMotion.matches) { reveal(); return; }
      animating = true;
      if (first) {
        button.classList.add('opening');
        if (today) button.classList.add('opening-today');
        doorBurst(button, today ? 22 : 12);
      } else {
        button.classList.add('reopening');
      }
      setTimeout(() => {
        animating = false;
        button.classList.remove('opening', 'opening-today', 'reopening');
        reveal();
      }, first ? (today ? 900 : 700) : 380);
    });
    grid.append(button);
  }
  grid.setAttribute('aria-busy', 'false');
  if (!dialog.open && activeDay) grid.querySelector(`[data-day="${activeDay}"]`)?.focus();
}

async function refresh() {
  try {
    calendar = await storage.loadCalendar();
    opened = loadProgress(calendar.year);
    render();
  } catch (error) {
    grid.setAttribute('aria-busy', 'false');
    reportError(status, error);
  }
}
window.addEventListener('storage', refresh);
window.addEventListener('calendar-updated', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (calendar && !dialog.open && !animating) render(); }, 60000);
refresh();
