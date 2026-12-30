// Which edition and host are running.
// - ?ch=store (see tools/build_store.mjs, tools/build_sheets.mjs): the Marketplace
//   edition — focus tools first, a short welcome, break reminders next to the
//   timer, and nothing unfinished on show.
// - ?host=sheets or <html data-host="sheets"> (see tools/build.mjs): running in
//   Google Sheets instead of Microsoft Excel.
const params = new URLSearchParams(globalThis.location?.search || '');
export const STORE = params.get('ch') === 'store';
export const HOST = globalThis.document?.documentElement?.dataset?.host === 'sheets' || params.get('host') === 'sheets' ? 'sheets' : 'excel';
export const IN_SHEETS = HOST === 'sheets';
