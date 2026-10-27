// Helper bersama Team Creative: penyimpanan, data tim, proyek & shooting.
// Urutan script: auth.js, payroll.js (hris), sidebar.js, hris.js (hris), app.js, <script halaman>
// pad2, esc, tglKey, parseTgl, store, absensiGabung, dll. datang dari hris/assets/js/hris.js
// Dari payroll.js: EMP, TODAY, HARI, BLN, inisial, $ | Dari sidebar.js: ME

// Penyimpanan di browser (localStorage). Ganti isi get/set jika nanti pakai backend.
const kstore = {
  get(k, def) {
    try {
      const v = JSON.parse(localStorage.getItem("creative_" + k));
      return v == null ? def : v;
    } catch (e) {
      return def;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("creative_" + k, JSON.stringify(v));
    } catch (e) {}
  },
};
const tgl = (s) => {
  const d = parseTgl(s);
  return (
    HARI[d.getDay()] + ", " + d.getDate() + " " + BLN[d.getMonth()].slice(0, 3)
  );
};
const plus = (n) => {
  const d = new Date(TODAY);
  d.setDate(d.getDate() + n);
  return tglKey(d);
};
const selisih = (s) => Math.round((parseTgl(s) - TODAY) / 864e5); // hari dari hari ini
const mnt = (t) => +t.slice(0, 2) * 60 + +t.slice(3);

// Anggota tim kreatif = semua pegawai selain CEO, Finance, HR, dan Business Development
const TIM = EMP.filter((e) => !/CEO|Finance|HR|Business/.test(e.jabatan));
const orang = (id) => EMP.find((e) => e.id === id);
const TAHAP = [
  ["brief", "Brief"],
  ["pra", "Pra-produksi"],
  ["shooting", "Shooting"],
  ["editing", "Editing"],
  ["review", "Review"],
  ["selesai", "Selesai"],
];
const JENIS = ["Video", "Foto", "Desain", "Campaign", "Konten sosmed"];
const proyek = () => kstore.get("proyek", []);
const shoot = () => kstore.get("shoot", []);
const aktif = () => proyek().filter((p) => p.tahap !== "selesai");
const namaTahap = (k) => TAHAP.find((t) => t[0] === k)[1];

function labelDeadline(p) {
  if (p.tahap === "selesai") return `<span class="tag t-ok">Selesai</span>`;
  const n = selisih(p.deadline);
  return n < 0
    ? `<span class="tag t-bad">Telat ${-n} hari</span>`
    : n === 0
      ? `<span class="tag t-warn">Hari ini</span>`
      : n <= 3
        ? `<span class="tag t-warn">${n} hari lagi</span>`
        : `<span class="tag t-acc">${n} hari lagi</span>`;
}

// Data awal (dummy) dibuat sekali saja; setelah itu semua perubahan tersimpan di browser.
(function seed() {
  if (kstore.get("seed")) return;
  const id = (jab) => (TIM.find((e) => e.jabatan === jab) || TIM[0]).id;
  const P = (n, judul, klien, jenis, tahap, hari, pic, brief) => ({
    id: n,
    judul,
    klien,
    jenis,
    tahap,
    deadline: plus(hari),
    pic: id(pic),
    brief,
  });
  kstore.set("proyek", [
    P(
      1,
      "Company Profile PT Maju Jaya",
      "PT Maju Jaya",
      "Video",
      "editing",
      6,
      "Editor",
      "Video profil 3 menit: sejarah, produk, dan testimoni pelanggan.",
    ),
    P(
      2,
      "Katalog Produk Musim Panas",
      "Toko Segar",
      "Foto",
      "shooting",
      3,
      "Photographer",
      "40 foto produk, background putih + 10 foto lifestyle.",
    ),
    P(
      3,
      "Iklan Ramadan 30 Detik",
      "Kopi Senja",
      "Campaign",
      "pra",
      14,
      "Production Manager",
      "TVC 30 detik, 1 hari shooting, 2 versi (16:9 dan 9:16).",
    ),
    P(
      4,
      "Redesign Logo Kopi Senja",
      "Kopi Senja",
      "Desain",
      "brief",
      21,
      "Creative Director",
      "Logo baru + panduan warna dan tipografi.",
    ),
    P(
      5,
      "Dokumentasi Event Peluncuran",
      "Bank Nusa",
      "Video",
      "review",
      2,
      "Videographer",
      "Highlight 2 menit + 5 klip pendek untuk media sosial.",
    ),
    P(
      6,
      "Konten Reels Bulanan",
      "Gaya Studio",
      "Konten sosmed",
      "editing",
      9,
      "Editor",
      "8 reels bulan ini, durasi 15–30 detik.",
    ),
    P(
      7,
      "Foto Produk Toko Batik",
      "Batik Lestari",
      "Foto",
      "selesai",
      -2,
      "Photographer",
      "Foto 25 motif batik untuk katalog online.",
    ),
    P(
      8,
      "Teaser Album Musik",
      "Nada Records",
      "Video",
      "pra",
      11,
      "Videographer",
      "Teaser 45 detik, gaya sinematik.",
    ),
  ]);
  kstore.set("shoot", [
    {
      id: 1,
      judul: "Katalog produk – hari 1",
      tgl: plus(1),
      mulai: "09:00",
      selesai: "13:00",
      lokasi: "Studio WTX",
      crew: [id("Photographer"), id("Production Manager")],
    },
    {
      id: 2,
      judul: "Dokumentasi event peluncuran",
      tgl: plus(4),
      mulai: "13:00",
      selesai: "18:00",
      lokasi: "Ballroom hotel (lokasi klien)",
      crew: [id("Videographer"), id("Photographer"), id("Production Manager")],
    },
    {
      id: 3,
      judul: "Teaser album – pengambilan gambar",
      tgl: plus(8),
      mulai: "10:00",
      selesai: "16:00",
      lokasi: "Gedung tua kota",
      crew: [id("Videographer"), id("Editor")],
    },
    {
      id: 4,
      judul: "Foto produk toko batik",
      tgl: plus(-3),
      mulai: "09:00",
      selesai: "12:00",
      lokasi: "Studio WTX",
      crew: [id("Photographer")],
    },
  ]);
  kstore.set("seed", 1);
})();

// ---- Sinkron dari pipeline Business Development ----
// Deal BD yang berstatus "menang" otomatis jadi proyek di Creative (mulai di tahap Brief),
// ditautkan lewat field dealId. Membaca localStorage "bd_pipeline" langsung (tanpa memuat bd-data.js),
// sama seperti BD membaca "creative_proyek". Aman dijalankan berulang (idempoten).
const bdDeals = () => {
  try {
    return JSON.parse(localStorage.getItem("bd_pipeline")) || [];
  } catch (e) {
    return [];
  }
};
const bdSama = (a, b) =>
  String(a || "")
    .trim()
    .toLowerCase() ===
  String(b || "")
    .trim()
    .toLowerCase();
const tambahHari = (s, n) => {
  const x = parseTgl(s);
  x.setDate(x.getDate() + n);
  return tglKey(x);
};
function jenisDariLayanan(s) {
  s = String(s || "").toLowerCase();
  if (/foto/.test(s)) return "Foto";
  if (/campaign|iklan|tvc/.test(s)) return "Campaign";
  if (/logo|desain/.test(s)) return "Desain";
  if (/reels|media sosial|konten/.test(s)) return "Konten sosmed";
  return "Video";
}
function sinkronDariBD() {
  const menang = bdDeals().filter((d) => d.tahap === "menang");
  if (!menang.length) return 0;
  const list = proyek();
  const pic = (
    TIM.find((e) => e.jabatan === "Production Manager") ||
    TIM[0] ||
    {}
  ).id;
  let ubah = 0;
  menang.forEach((d) => {
    let p = list.find((x) => x.dealId === d.id);
    if (!p) {
      // proyek lama (belum tertaut) milik klien yang sama: tautkan, jangan dobel
      const lepas = list.filter(
        (x) => x.dealId == null && bdSama(x.klien, d.klien),
      );
      if (lepas.length === 1) {
        p = lepas[0];
        p.dealId = d.id;
        ubah++;
      }
    }
    if (!p) {
      const selesai = d.proyek === "selesai";
      const dl = tambahHari(d.tutup, 30);
      list.push({
        id: list.reduce((m, x) => Math.max(m, x.id), 0) + 1,
        judul: d.layanan,
        klien: d.klien,
        jenis: jenisDariLayanan(d.layanan),
        tahap: selesai ? "selesai" : "brief",
        deadline: selesai ? d.tutup : dl > plus(7) ? dl : plus(7),
        pic,
        brief: d.catatan || "",
        dealId: d.id,
      });
      ubah++;
    } else {
      if (p.klien !== d.klien) {
        p.klien = d.klien; // klien diganti namanya di BD
        ubah++;
      }
      if (d.proyek === "selesai" && p.tahap !== "selesai") {
        p.tahap = "selesai";
        ubah++;
      }
    }
  });
  if (ubah) kstore.set("proyek", list);
  return ubah;
}
sinkronDariBD();
