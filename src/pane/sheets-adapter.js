// The only code that talks to Google Sheets (via the Apps Script sidebar shell).
// It listens for two *signals* posted by Sidebar.html:
//   - a sheet edit happened -> onEdit()   (no values, no address)
//   - the selection moved   -> onSelect() (no values, no address)
// It never reads cell values, never asks for ranges and never writes to the
// spreadsheet.

export const SHEETS_SOURCE = 'ergopets-sheets';
export const PANE_SOURCE = 'ergopets-pane';

/** Google Apps Script HtmlService serves sidebars from *.googleusercontent.com. */
export function isAllowedSheetsOrigin(origin, ownOrigin = globalThis.location?.origin) {
  if (!origin || typeof origin !== 'string') return false;
  if (ownOrigin && origin === ownOrigin) return true;
  try {
    const u = new URL(origin);
    if (u.protocol !== 'https:') return false;
    return u.hostname === 'script.google.com' || u.hostname.endsWith('.googleusercontent.com');
  } catch {
    return false;
  }
}

export async function connectSheets({ onEdit, onSelect, timeoutMs = 4000, win = globalThis.window } = {}) {
  if (!win || !win.parent || win.parent === win) return { mode: 'browser' };
  const ownOrigin = win.location?.origin;
  return new Promise((resolve) => {
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const hear = (e) => {
      if (e.source !== win.parent) return;
      if (!isAllowedSheetsOrigin(e.origin, ownOrigin)) return;
      const m = e.data;
      if (!m || m.source !== SHEETS_SOURCE) return;
      if (m.type === 'hello') { done({ mode: 'sheets' }); return; }
      if (m.type === 'no-events') { done({ mode: 'sheets-no-events' }); return; }
      if (m.type === 'edit') { done({ mode: 'sheets' }); onEdit?.(); return; }
      if (m.type === 'select') { done({ mode: 'sheets' }); onSelect?.(); return; }
    };
    win.addEventListener('message', hear);
    const timer = setTimeout(() => done({ mode: 'sheets-no-events' }), timeoutMs);
    try {
      win.parent.postMessage({ source: PANE_SOURCE, type: 'ready' }, '*');
    } catch {
      done({ mode: 'sheets-no-events' });
    }
  });
}
