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
// Versi 2: proyek seed disamakan dengan deal "Menang" di seed Business Development (klien & layanan sama),
// supaya otomatis tertaut ke deal + kode proyek. Menaikkan angka versi = seed dibuat ulang.
const VERSI_SEED_CREATIVE = 3;
(function seed() {
  if (kstore.get("seed") === VERSI_SEED_CREATIVE) return;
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
      "Video company profile",
      "Mandala Kinetik",
      "Video",
      "editing",
      6,
      "Production Manager",
      "Video profil perusahaan: sejarah, produk, dan testimoni. Rough cut minggu depan.",
    ),
    P(
      2,
      "Paket konten 1 bulan",
      "Tandem Coffee Lab",
      "Konten sosmed",
      "shooting",
      8,
      "Videographer",
      "Paket konten feed & reels untuk 1 bulan.",
    ),
    P(
      3,
      "Dokumentasi event",
      "Dinas Pariwisata Sumut",
      "Video",
      "selesai",
      -10,
      "Videographer",
      "Dokumentasi foto & video event, highlight 2 menit.",
    ),
    P(
      4,
      "Foto menu & produk",
      "Meja Sembilan",
      "Foto",
      "selesai",
      -20,
      "Photographer",
      "Foto menu dan produk untuk katalog.",
    ),
  ]);
  kstore.set("shoot", [
    {
      id: 1,
      judul: "Shooting company profile – hari 1",
      tgl: plus(1),
      mulai: "09:00",
      selesai: "13:00",
      lokasi: "Kantor Mandala Kinetik",
      crew: [id("Videographer"), id("Production Manager")],
    },
    {
      id: 2,
      judul: "Konten bulanan Tandem Coffee Lab",
      tgl: plus(4),
      mulai: "13:00",
      selesai: "17:00",
      lokasi: "Studio WTX",
      crew: [id("Videographer"), id("Photographer")],
    },
    {
      id: 3,
      judul: "Shooting company profile – hari 2",
      tgl: plus(8),
      mulai: "10:00",
      selesai: "16:00",
      lokasi: "Area produksi Mandala Kinetik",
      crew: [id("Videographer"), id("Production Manager")],
    },
    {
      id: 4,
      judul: "Foto menu Meja Sembilan",
      tgl: plus(-22),
      mulai: "09:00",
      selesai: "12:00",
      lokasi: "Meja Sembilan",
      crew: [id("Photographer")],
    },
  ]);
  kstore.set("proyek_dihapus", []);
  kstore.set("seed", VERSI_SEED_CREATIVE);
})();

// ---- Sinkron dengan pipeline Business Development ----
// Membaca localStorage "bd_pipeline" langsung (tanpa memuat bd-data.js). Aturan:
//  1. Proyek dibuat HANYA untuk deal "menang" yang DP-nya sudah terpenuhi (deal.proyek bukan "menunggu_dp").
//  2. Tiap proyek membawa KODE PROYEK dari deal (kode dibuat bizdev/assets/js/bd-kode.js; jika belum ada dihitung dengan rumus yang sama).
//  3. Proyek yang dihapus manual di Creative tidak dibuat ulang (daftar "proyek_dihapus").
//  4. Deal selesai di BD -> proyek selesai; deal dibuka lagi (berjalan) -> proyek kembali ke Review.
//     Sebaliknya, selesai/dibuka di Creative ditulis ke deal lewat bdSelaraskanSelesai().
//  5. Deal yang keluar dari "menang" / dihapus -> proyek diberi tanda dealBatal (tidak dihapus karena mungkin sudah ada pekerjaan).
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
// Rumus kode sama persis dengan kodeDari() di bizdev/assets/js/bd-kode.js
function kodeDari(d) {
  const CEK = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const t = d.tutup || tglKey(TODAY);
  const yymm = t.slice(2, 4) + t.slice(5, 7);
  const no = String(d.id).padStart(4, "0");
  const huruf =
    CEK[
      [...(yymm + no)].reduce(
        (a, c) => (a * 31 + c.charCodeAt(0)) % CEK.length,
        7,
      )
    ];
  return "WTX-" + yymm + "-" + no + "-" + huruf;
}
function jenisDariLayanan(s) {
  s = String(s || "").toLowerCase();
  if (/foto/.test(s)) return "Foto";
  if (/campaign|iklan|tvc/.test(s)) return "Campaign";
  if (/logo|desain/.test(s)) return "Desain";
  if (/reels|media sosial|konten/.test(s)) return "Konten sosmed";
  return "Video";
}

// Creative -> BD: tahap "selesai" di Creative menyelesaikan deal (mengisi tglSelesai -> tenggat pelunasan di Finance mulai dihitung).
function bdSelaraskanSelesai(p) {
  if (!p || p.dealId == null) return;
  const deals = bdDeals(),
    d = deals.find((x) => x.id === p.dealId);
  if (!d || d.tahap !== "menang" || d.proyek === "menunggu_dp") return;
  let ubah = false;
  if (p.tahap === "selesai" && d.proyek !== "selesai") {
    d.proyek = "selesai";
    d.tglSelesai = tglKey(TODAY);
    d.tempoHari = d.tempoHari || 30;
    ubah = true;
  } else if (p.tahap !== "selesai" && d.proyek === "selesai") {
    d.proyek = "berjalan";
    delete d.tglSelesai;
    ubah = true;
  }
  if (ubah) {
    try {
      localStorage.setItem("bd_pipeline", JSON.stringify(deals));
    } catch (e) {}
  }
}

function sinkronDariBD() {
  const semua = bdDeals(),
    menang = semua.filter((d) => d.tahap === "menang"),
    list = proyek(),
    dihapus = kstore.get("proyek_dihapus", []),
    pic = (TIM.find((e) => e.jabatan === "Production Manager") || TIM[0] || {})
      .id;
  let ubah = 0;

  // 5) deal sudah tidak "menang" / hilang
  if (semua.length) {
    const idMenang = new Set(menang.map((d) => d.id));
    list.forEach((p) => {
      if (p.dealId == null) return;
      const batal = !idMenang.has(p.dealId);
      if (batal !== !!p.dealBatal) {
        if (batal) p.dealBatal = true;
        else delete p.dealBatal;
        ubah++;
      }
    });
  }

  menang.forEach((d) => {
    let p = list.find((x) => x.dealId === d.id);
    const kode = d.kode || kodeDari(d);
    if (!p) {
      if (dihapus.includes(d.id)) return; // 3) sengaja dihapus
      if (d.proyek === "menunggu_dp") return; // 1) DP belum masuk
      // proyek lama (belum tertaut) milik klien yang sama: tautkan, jangan dobel
      const lepas = list.find(
        (x) =>
          x.dealId == null &&
          bdSama(x.klien, d.klien) &&
          bdSama(x.judul, d.layanan),
      );
      if (lepas) {
        p = lepas;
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
        kode,
      });
      ubah++;
    } else {
      if (p.klien !== d.klien) {
        p.klien = d.klien; // klien diganti namanya di BD
        ubah++;
      }
      if (p.kode !== kode) {
        p.kode = kode;
        ubah++;
      }
      // 4) status selesai mengikuti deal
      if (d.proyek === "selesai" && p.tahap !== "selesai") {
        p.tahap = "selesai";
        ubah++;
      } else if (d.proyek === "berjalan" && p.tahap === "selesai") {
        p.tahap = "review";
        ubah++;
      }
    }
  });
  if (ubah) kstore.set("proyek", list);
  return ubah;
}
sinkronDariBD();
