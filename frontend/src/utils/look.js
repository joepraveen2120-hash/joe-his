import { useSyncExternalStore } from 'react';

// How this computer shows the app: the colours and the menu. It belongs to the computer, not to a person, so it stays after signing out.
const NIGHT = 'his_night', MENU = 'his_menu';
const listeners = new Set();
const tell = () => listeners.forEach(f => f());
const subscribe = f => { listeners.add(f); return () => listeners.delete(f); };

/** Signs out in this browser: everything saved is removed, except how the app looks. */
export function forgetUser() {
  const kept = [NIGHT, MENU].map(key => [key, localStorage.getItem(key)]);
  localStorage.clear();
  kept.forEach(([key, value]) => { if (value !== null) localStorage.setItem(key, value); });
}

/** Night colours: index.html sets them before the first picture, so that the page does not flash. */
export function useNight() {
  const night = useSyncExternalStore(subscribe, () => 'night' in document.documentElement.dataset);
  const flip = () => {
    if (night) delete document.documentElement.dataset.night; else document.documentElement.dataset.night = '1';
    localStorage.setItem(NIGHT, night ? '' : '1');
    tell();
  };
  return [night, flip];
}

// Everything is open at first, so that nobody misses a page. What was folded in an earlier version of the menu is not taken over.
const FIRST = { v: 3, slim: false, folded: {} };
let menu;
function readMenu() {
  if (!menu) {
    try { const kept = JSON.parse(localStorage.getItem(MENU)); menu = { ...FIRST, slim: !!kept?.slim, ...(kept?.v === FIRST.v && kept) }; } catch { menu = FIRST; }
  }
  return menu;
}
/** The menu: narrow or wide, and which groups and pages with parts are folded. */
export function useMenuLook() {
  const look = useSyncExternalStore(subscribe, readMenu);
  const change = more => { menu = { ...readMenu(), ...more }; localStorage.setItem(MENU, JSON.stringify(menu)); tell(); };
  return [look, change];
}

const small = window.matchMedia('(max-width: 1120px)');
const follow = tell => { small.addEventListener('change', tell); return () => small.removeEventListener('change', tell); };
/** Whether the window is so small (a tablet, half a screen) that the menu shows only its icons */
export const useSmallWindow = () => useSyncExternalStore(follow, () => small.matches);

/** Tells the styles how much room a scroll bar takes on this computer (--bar): some pixels on Windows, none on a Mac – until a mouse is plugged in. */
export function measureScrollBar() {
  const probe = document.createElement('div'), inside = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;width:90px;height:90px;overflow:scroll'; probe.append(inside); document.body.append(probe);
  new ResizeObserver(() => document.documentElement.style.setProperty('--bar', `${90 - inside.clientWidth}px`)).observe(inside);
}
