/**
 * The button of app-kit's question before what was typed is dropped, by its name: "Sil ve çık" since
 * 8.29 ("Sil ve kapat" where a tab is closed), "Kaydetmeden devam et" and "Kaydetmeden çık" before it.
 */
const LEAVE_BUTTON =
  "role=button[name=/^(Sil ve (çık|kapat)|Kaydetmeden (devam et|çık))$/] >> nth=0";

export { LEAVE_BUTTON };
