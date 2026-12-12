// assets/js/db.js — muat PALING PERTAMA di setiap halaman portal (sebelum auth.js / payroll.js).
// DATABASE = sumber kebenaran. localStorage hanya cache sementara untuk kode yang sinkron.
(() => {
  const SUPABASE_URL = "https://kgqqgwpnmcfxzdzjibcd.supabase.co";
  const ANON_KEY = "sb_publishable_7xSiXTgvfkoHlvYhSdh55w_rBKMMh-Q";
  const API = SUPABASE_URL + "/rest/v1/kv";
  const POLL_MS = 8000;
  const PREFIX = /^(hris_|bd_|creative_|wtx_)/;
  // Key sb_publishable_ BUKAN JWT: jangan kirim sebagai Authorization Bearer (akan 401).
  const H = {
    apikey: ANON_KEY,
    "Content-Type": "application/json",
  };

  const asli = {
    set: Storage.prototype.setItem,
    get: Storage.prototype.getItem,
  };
  const enc = encodeURIComponent;
  const ver = {}; // versi server terakhir per key
  const known = {}; // nilai terakhir yang sama dengan server
  const antre = new Set(); // key menunggu dikirim
  let since = "1970-01-01T00:00:00+00:00";
  let timer = null;
  let mode = "ok"; // ok | menunggu (database kosong, bukan IT/CEO) | offline

  const sinkron = (k) => PREFIX.test(k);
  const lokalGet = (k) => asli.get.call(localStorage, k);
  const lokalSet = (k, v) => asli.set.call(localStorage, k, v);
  const lokalKeys = () => Object.keys(localStorage).filter(sinkron);
  const notif = (k) => {
    try {
      window.dispatchEvent(new StorageEvent("storage", { key: k }));
    } catch (e) {}
  };
  // fetch dengan keepalive dibatasi ±64 KB oleh browser: pakai hanya untuk isi kecil
  const bolehKeepalive = (s) => new Blob([s]).size < 60000;

  // Hanya IT / CEO yang boleh mengisi database pertama kali (seed awal)
  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem("userData"));
    } catch (e) {
      return null;
    }
  })();
  const bolehSeed = !!(
    user &&
    Array.isArray(user.status) &&
    user.status.some((s) => s === "IT" || s === "CEO")
  );

  // ---------- Indikator status kecil di pojok kiri bawah ----------
  let badge = null;
  function status(teks, warna) {
    return; // badge tidak ditampilkan, matikan return untuk menampilkan. (badge mengganggu tampilan portal, tapi berguna untuk debugging.)
    const pasang = () => {
      if (!badge) {
        badge = document.createElement("div");
        badge.style.cssText =
          "position:fixed;right:12px;bottom:12px;z-index:99999;padding:5px 12px;border:2.5px solid #111;border-radius:99px;font:700 12px system-ui,sans-serif;color:#111;box-shadow:2px 2px 0 #111;max-width:80vw";
        document.body.appendChild(badge);
      }
      badge.textContent = teks;
      badge.style.background = warna;
    };
    if (document.body) pasang();
    else document.addEventListener("DOMContentLoaded", pasang, { once: true });
  }
  const OK = () => status("● Database tersambung", "#b6f23c");

  // ---------- Gabung (dua user mengubah key yang sama) ----------
  // Array digabung per item (kunci: no / dibuat+id / id), objek digabung rekursif, nilai tunggal: lokal menang.
  // Catatan: item yang DIHAPUS salah satu user bisa muncul lagi setelah digabung.
  const kunci = (x) =>
    x && typeof x === "object"
      ? (x.no ?? (x.dibuat ? x.dibuat + "|" + x.id : x.id) ?? JSON.stringify(x))
      : JSON.stringify(x);
  function gabungVal(a, b) {
    if (Array.isArray(a) && Array.isArray(b)) {
      const m = new Map(a.map((x) => [kunci(x), x]));
      b.forEach((x) => {
        const k = kunci(x);
        m.set(k, m.has(k) ? gabungVal(m.get(k), x) : x);
      });
      return [...m.values()];
    }
    if (
      a &&
      b &&
      typeof a === "object" &&
      typeof b === "object" &&
      !Array.isArray(a) &&
      !Array.isArray(b)
    ) {
      const o = { ...a };
      for (const k in b) o[k] = k in a ? gabungVal(a[k], b[k]) : b[k];
      return o;
    }
    return b;
  }
  function gabung(serverStr, lokalStr) {
    try {
      return JSON.stringify(
        gabungVal(JSON.parse(serverStr), JSON.parse(lokalStr)),
      );
    } catch (e) {
      return lokalStr;
    }
  }

  // ---------- Terapkan data server ke cache lokal (server selalu menang) ----------
  function terapkan(rows, beritahu) {
    rows.forEach((r) => {
      if (antre.has(r.key)) return; // ada perubahan lokal yang belum terkirim
      ver[r.key] = r.version;
      known[r.key] = r.value;
      if (r.updated_at > since) since = r.updated_at;
      if (lokalGet(r.key) !== r.value) {
        lokalSet(r.key, r.value);
        if (beritahu) notif(r.key);
      }
    });
  }

  // ---------- 1) Muat awal (sinkron, supaya data siap sebelum script lain jalan) ----------
  try {
    const x = new XMLHttpRequest();
    x.open("GET", API + "?select=*&limit=5000", false);
    Object.entries(H).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.send(null);
    if (x.status !== 200) throw new Error("HTTP " + x.status);
    const rows = JSON.parse(x.responseText);
    if (rows.length) {
      // Database sudah berisi: buang cache lokal yang tidak ada di database (sisa data lama), lalu pakai data database
      const adaDb = new Set(rows.map((r) => r.key));
      lokalKeys().forEach((k) => !adaDb.has(k) && localStorage.removeItem(k));
      terapkan(rows, false);
      OK();
    } else if (bolehSeed) {
      // Database kosong + akun IT/CEO: data yang ada/di-generate di sini menjadi data awal untuk semua user
      lokalKeys().forEach((k) => antre.add(k));
      status("● Mengisi database awal…", "#ffd23f");
    } else {
      // Database kosong + bukan IT/CEO: jangan membuat data sendiri
      lokalKeys().forEach((k) => localStorage.removeItem(k));
      mode = "menunggu";
      status(
        "Database masih kosong. Minta IT/CEO membuka portal dulu.",
        "#ff9a9a",
      );
    }
  } catch (e) {
    mode = "offline";
    console.warn("db.js: database tidak terjangkau", e);
    status("⚠ Database tidak terjangkau, perubahan belum tersimpan", "#ff9a9a");
  }

  // ---------- 2) Kirim perubahan ----------
  async function kirim(k) {
    let nilai = lokalGet(k);
    if (nilai == null || nilai === known[k]) return;
    nilai = String(nilai);

    for (let i = 0; i < 4; i++) {
      const base = ver[k];
      let r;
      if (base == null) {
        const body = JSON.stringify({ key: k, value: nilai, version: 1 });
        r = await fetch(API, {
          method: "POST",
          keepalive: bolehKeepalive(body),
          headers: {
            ...H,
            Prefer: "return=representation,resolution=ignore-duplicates",
          },
          body,
        });
      } else {
        const body = JSON.stringify({ value: nilai, version: base + 1 });
        r = await fetch(API + "?key=eq." + enc(k) + "&version=eq." + base, {
          method: "PATCH",
          keepalive: bolehKeepalive(body),
          headers: { ...H, Prefer: "return=representation" },
          body,
        });
      }

      if (!r.ok) {
        const detail = await r.text();
        console.error(`db.js: gagal kirim "${k}" (HTTP ${r.status}):`, detail);
        throw new Error("HTTP " + r.status);
      }

      const rows = await r.json();
      if (rows.length) {
        ver[k] = rows[0].version;
        known[k] = nilai;
        if (rows[0].updated_at > since) since = rows[0].updated_at;
        return;
      }

      // Kosong = key sudah ada di server atau versi berubah: ambil versi terbaru lalu gabung
      const cek = await fetch(API + "?key=eq." + enc(k), { headers: H });
      if (!cek.ok) throw new Error("HTTP " + cek.status);
      const s = await cek.json();

      if (!s.length) {
        ver[k] = null;
        continue;
      }
      ver[k] = s[0].version;
      nilai = gabung(s[0].value, nilai);
      lokalSet(k, nilai);
      notif(k);
    }
  }
  async function flush() {
    timer = null;
    const keys = [...antre];
    antre.clear();
    if (keys.length) status("● Menyimpan ke database…", "#ffd23f");
    let gagal = false;
    for (const k of keys) {
      try {
        await kirim(k);
      } catch (e) {
        console.warn('db.js: gagal menyimpan "' + k + '", akan dicoba lagi', e);
        antre.add(k);
        gagal = true;
      }
    }
    if (gagal) {
      status("⚠ Gagal menyimpan, mencoba lagi…", "#ff9a9a");
      jadwalkan(4000);
    } else OK();
  }
  function jadwalkan(ms = 400) {
    if (!timer) timer = setTimeout(flush, ms);
  }

  // Semua tulisan ke key sinkron otomatis dikirim ke database
  Storage.prototype.setItem = function (k, v) {
    asli.set.call(this, k, v);
    if (
      this === localStorage &&
      sinkron(k) &&
      mode !== "menunggu" &&
      String(v) !== known[k]
    ) {
      antre.add(k);
      jadwalkan();
    }
  };
  // removeItem / clear TIDAK diteruskan ke database (pembersihan lokal tidak menghapus data bersama).

  // ---------- 3) Tarik perubahan user lain ----------
  async function tarik() {
    if (document.hidden) return;
    try {
      if (mode === "menunggu") {
        const r = await fetch(API + "?select=key&limit=1", { headers: H });
        if (r.ok && (await r.json()).length) location.reload();
        return;
      }
      const r = await fetch(
        API + "?select=*&updated_at=gt." + enc(since) + "&order=updated_at.asc",
        { headers: H },
      );
      if (r.ok) {
        terapkan(await r.json(), true);
        if (mode === "offline") {
          mode = "ok";
          OK();
        }
      }
    } catch (e) {
      if (mode === "ok") {
        mode = "offline";
        status("⚠ Database tidak terjangkau", "#ff9a9a");
      }
    }
  }
  setInterval(tarik, POLL_MS);
  document.addEventListener(
    "visibilitychange",
    () => !document.hidden && tarik(),
  );
  window.addEventListener("pagehide", () => antre.size && flush());

  if (antre.size) jadwalkan(1000);
  window.DB = { flush, tarik };
})();
