// Which edition is running. The Microsoft Marketplace manifest opens the pane
// with ?ch=store (see tools/build_store.mjs); every other install has no mark.
//
// The Store edition is the same add-in with the focus tools first: a short
// welcome, Focus and Sounds at the front of the PetPhone, break reminders next
// to the timer, and nothing that isn't in this version yet.
export const STORE = new URLSearchParams(location.search).get('ch') === 'store';
