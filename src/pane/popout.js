// Letting the pets out of Excel. Three ways, depending on where we're running:
//   window  - Excel's own dialog window (or a pop-up in a browser). It can sit
//             anywhere on screen and stays in touch with the pane, so pets still
//             notice you working.
//   browser - a page in the person's browser, separate from Excel.
//   float   - from a browser page: a small window that stays on top of everything.
// Only the pets' own settings are passed along, never anything from a workbook.

import { STORE, IN_SHEETS } from './channel.js';

const params = new URLSearchParams(location.search);
/** null in the ordinary pane, otherwise 'window', 'browser' or 'float'. */
export const POPOUT = ['window', 'browser', 'float'].find((k) => k === params.get('popout')) || null;

const ui = () => globalThis.Office?.context?.ui;
const event = (name) => globalThis.Office?.EventType?.[name] || name[0].toLowerCase() + name.slice(1);
const supports = (set, v) => { try { return !!globalThis.Office.context.requirements.isSetSupported(set, v); } catch { return false; } };
const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };
const badgeAddress = () => new URL(location.pathname.endsWith('/sheets.html') ? 'badge-sheets.html' : 'badge.html', location.href).href.split(/[?#]/)[0];
const address = (kind) => {
  const u = new URL(location.href);
  const host = IN_SHEETS && !u.pathname.endsWith('/sheets.html') ? '&host=sheets' : '';
  u.search = `?popout=${kind}${host}${STORE ? '&ch=store' : ''}`;
  u.hash = '';
  return u;
};
const canFloat = () => {
  if (!('documentPictureInPicture' in window)) return false;
  try { return window.top === window; } catch { return false; }
};

/** Which ways out there are from here. `inOffice`: running inside Excel. `inSheets`: inside Google Sheets. */
export function waysOut(inOffice, inSheets = false) {
  return {
    window: !POPOUT && (!inOffice || (supports('DialogApi', '1.2') && !!ui()?.displayDialogAsync)),
    browser: !POPOUT && (inOffice || inSheets),
    float: !inOffice && !inSheets && POPOUT !== 'float' && POPOUT !== 'window' && canFloat(),
  };
}

/** The badge's own window, and which kind: on top of everything if the browser can, or null if there's no way. */
export function badgeWay(inOffice, inSheets = false) {
  if (POPOUT === 'window' || POPOUT === 'float') return null; // it's already in a small window
  if (inOffice) return waysOut(true).window ? 'window' : null;
  if (inSheets) return 'window';
  return canFloat() ? 'float' : 'window';
}

/**
 * Opens a window for the pets, or a tiny one for just the badge.
 * Resolves to { send(msg), close() }, or null if it was blocked.
 */
export function openWindow({ inOffice, badge = false, onMessage, onClosed }) {
  const url = badge ? `${badgeAddress()}${inOffice ? '?via=excel' : ''}` : `${address('window').href}${inOffice ? '&via=excel' : ''}`; // so the window knows who to answer
  if (inOffice) {
    // Office sizes its windows as a share of the screen, and never goes below about 250 x 150
    const share = (px, all) => Math.min(80, Math.max(1, Math.ceil((px / all) * 100)));
    const size = badge ? { width: share(330, screen.width), height: share(150, screen.height) } : { width: 22, height: 65 };
    return new Promise((resolve) => {
      const ask = (tries) => ui().displayDialogAsync(url, size, (r) => {
        if (r.status !== 'succeeded' && r.error?.code === 12007 && tries) { setTimeout(ask, 400, tries - 1); return; } // the last window is still closing
        if (r.status !== 'succeeded') { resolve(null); return; }
        const d = r.value;
        d.addEventHandler(event('DialogMessageReceived'), (e) => onMessage(parse(e.message)));
        d.addEventHandler(event('DialogEventReceived'), () => onClosed());
        resolve({ send: (m) => { try { d.messageChild(JSON.stringify(m)); } catch { /* it has just closed */ } }, close: () => d.close() });
      });
      ask(3);
    });
  }
  const w = badge ? window.open(url, 'ergopets-badge', 'popup,width=330,height=90') : window.open(url, 'ergopets-window', 'popup,width=360,height=620');
  if (!w) return Promise.resolve(null);
  const hear = (e) => { if (e.source === w && e.origin === location.origin) onMessage(parse(e.data)); };
  window.addEventListener('message', hear);
  const watch = setInterval(() => { if (w.closed) { clearInterval(watch); window.removeEventListener('message', hear); onClosed(); } }, 500);
  return Promise.resolve({ send: (m) => w.postMessage(JSON.stringify(m), location.origin), close: () => w.close() });
}

/** In the window: talk to the pane that opened it. Resolves to { send } or null. */
export async function reachPane(onMessage) {
  if (params.get('via') !== 'excel') {
    const pane = window.opener || (window.parent !== window ? window.parent : null);
    if (!pane) return null;
    window.addEventListener('message', (e) => { if (e.origin === location.origin && e.source !== window) onMessage(parse(e.data)); });
    return { send: (m) => pane.postMessage(JSON.stringify(m), location.origin) };
  }
  if (!globalThis.Office?.onReady) return null;
  await globalThis.Office.onReady();
  if (!ui()?.messageParent) return null;
  await new Promise((done) => ui().addHandlerAsync(event('DialogParentMessageReceived'), (e) => onMessage(parse(e.message)), done));
  return { send: (m) => { try { ui().messageParent(JSON.stringify(m)); } catch { /* the pane has gone */ } } };
}

/** Opens a page in the person's browser. The pets travel after the #, which is never sent to a server. */
export function openInBrowser(luggage) {
  const u = address('browser');
  u.hash = `pets=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(luggage))))}`;
  if (ui()?.openBrowserWindow && supports('OpenBrowserWindowApi', '1.1')) ui().openBrowserWindow(u.href);
  else window.open(u.href, '_blank', 'noopener');
}

/** What openInBrowser() packed, once: it's then cleared from the address bar. */
export function unpack() {
  const m = /^#pets=(.+)$/.exec(location.hash);
  if (!m) return null;
  // Office.js blanks out history.replaceState on the page, so borrow the browser's own
  History.prototype.replaceState.call(history, null, '', location.pathname + location.search);
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(decodeURIComponent(m[1])), (c) => c.charCodeAt(0)))); } catch { return null; }
}

/** A small window that stays on top of everything else. Needs a click, and Chrome or Edge. */
export async function floatOnTop(onClosed) {
  const w = await window.documentPictureInPicture.requestWindow({ width: 340, height: 540 });
  const f = w.document.createElement('iframe');
  f.src = address('float').href;
  f.allow = 'autoplay';
  f.title = 'ErgoPets';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
  w.document.body.style.margin = '0';
  w.document.title = 'ErgoPets';
  w.document.body.append(f);
  w.addEventListener('pagehide', onClosed, { once: true });
  return { close: () => w.close() };
}

/** The badge, on top of everything. The same shape as openWindow(). */
export async function floatBadge({ onMessage, onClosed }) {
  const w = await window.documentPictureInPicture.requestWindow({ width: 320, height: 76 });
  const f = w.document.createElement('iframe');
  f.src = badgeAddress();
  f.title = 'Session timer';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
  w.document.body.style.margin = '0';
  w.document.title = 'ErgoPets';
  w.addEventListener('message', (e) => { if (e.source === f.contentWindow && e.origin === location.origin) onMessage(parse(e.data)); });
  w.addEventListener('pagehide', onClosed, { once: true });
  w.document.body.append(f);
  return { send: (m) => f.contentWindow?.postMessage(JSON.stringify(m), location.origin), close: () => w.close() };
}
