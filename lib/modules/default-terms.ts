import type { TermRule } from "../types";

// Whole words with the Turkish endings the screens use (plural, possessive, case), so "Hesaplar"
// and "Kaynağı" are caught while "Model" (not "Mod") and "Hesaplama" (calculation) are not.
const word = (stem: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}_])(?:${stem})(?![\\p{L}\\p{N}_])`, "iu");

/**
 * The forbidden words of TASARIM.md section 9 and the user's word for each. Products add their
 * own (`ux/<motor>.md`) by spreading this list.
 */
const DEFAULT_TERMS: readonly TermRule[] = [
  {
    pattern: word(
      "hesap(?:lar|ları|ların|lara|larda|lardan)?|hesab(?:ı|ın|a|ta|tan)"
    ),
    instead: "Müşteri (tedarikçiyse Tedarikçi)",
  },
  {
    pattern: word("cari(?:ler|leri|lerin|nin|yi|ye|de|den)?"),
    instead: "Müşteri (tedarikçiyse Tedarikçi)",
  },
  {
    pattern: word("kaynak(?:lar|ları|ların|lara)?|kaynağ(?:ı|ın|a)"),
    instead: "işin kelimesi (Lift, Usta, Oda…)",
  },
  {
    pattern: word("nesne(?:ler|leri|si|sini|yi|ye)?"),
    instead: "Araç, Cihaz…",
  },
  {
    pattern: word("kart(?:lar|ları|lı|sız|ı|ın)?"),
    instead: "Parça, Hizmet; listede olan / listede olmayan",
  },
  { pattern: word("kip(?:ler|i)?"), instead: "Seçenek" },
  { pattern: word("mod(?:lar|u|unu|da)?"), instead: "Seçenek" },
  { pattern: word("lokasyon(?:lar|u|da)?"), instead: "Yer, Raf, Depo" },
  {
    pattern: word(
      "modül(?:ler|leri|ü)?|kayıt türü|kayıt türleri|varlık(?:lar)?|entity"
    ),
    instead: "menü maddesinin adı",
  },
  { pattern: word("dashboard"), instead: "Bugün" },
  { pattern: word("workflow"), instead: "İş akışı" },
  { pattern: word("status"), instead: "Durum" },
  {
    pattern: word("sync|senkronize(?: et)?|senkronizasyon"),
    instead: "Eşitle",
  },
  { pattern: word("validasyon"), instead: "Kontrol" },
  { pattern: word("parametre(?:ler|leri|si)?"), instead: "Ayar" },
];

export default DEFAULT_TERMS;
