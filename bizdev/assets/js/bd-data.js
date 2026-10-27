// Lapisan data Business Development.
// Dipakai portal BD (dashboard, pipeline, klien, meeting) DAN halaman HRIS Finance (anggaran.js, utang-piutang.js),
// supaya data klien yang berjalan satu sumber dengan pipeline.
// Urutan script: payroll.js, sidebar.js, hris.js, bd-data.js, (app.js / script halaman)
// Memakai dari payroll.js/hris.js: EMP, TODAY, HARI, BLN, tglKey, parseTgl
// Hanya satu variabel global yang dibuat: BD (supaya tidak bentrok dengan script HRIS lain).
(function () {
  const VERSI_SEED = 2;
  // true = data demo ikut "bergerak" tiap minggu (lead baru, deal maju, menang/kalah, proyek selesai, meeting baru).
  // Hasilnya deterministik per nomor minggu, dan minggu yang terlewat dikejar otomatis saat halaman dibuka.
  // false = data demo diam. Untuk mencoba tanpa menunggu: di console jalankan localStorage.bd_minggu = (angka - 2), lalu muat ulang.
  const SEED_MINGGUAN = true;
  const MAKS_KEJAR = 12; // paling banyak mengejar 12 minggu terlewat

  // ---------- Penyimpanan (localStorage, awalan "bd_"). Ganti isi get/set jika nanti pakai backend ----------
  const bstore = {
    get(k, def) {
      try {
        const v = JSON.parse(localStorage.getItem("bd_" + k));
        return v == null ? def : v;
      } catch (e) {
        return def;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem("bd_" + k, JSON.stringify(v));
      } catch (e) {}
    },
  };

  // Kalau daftar pegawai (id/NIK) berubah, data BD lama (pic menunjuk id lama) dibersihkan sekali.
  (function cekVersiPegawaiBD() {
    const sig = EMP.map((e) => e.id + ":" + e.nik).join(",");
    try {
      if (localStorage.getItem("bd_sig") === sig) return;
      Object.keys(localStorage)
        .filter((k) => /^bd_/.test(k))
        .forEach((k) => localStorage.removeItem(k));
      localStorage.setItem("bd_sig", sig);
    } catch (e) {}
  })();

  // ---------- Helper tanggal ----------
  const plus = (n) => {
    const d = new Date(TODAY);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  const selisih = (s) => Math.round((parseTgl(s) - TODAY) / 864e5); // hari dari hari ini
  const tgl = (s) => {
    const d = parseTgl(s);
    return (
      HARI[d.getDay()] +
      ", " +
      d.getDate() +
      " " +
      BLN[d.getMonth()].slice(0, 3)
    );
  };
  const sama = (a, b) =>
    String(a || "")
      .trim()
      .toLowerCase() ===
    String(b || "")
      .trim()
      .toLowerCase();

  // ---------- Tim & tahap ----------
  // Anggota tim BD diambil dari seed pegawai di payroll.js (jabatan "Business Development")
  const TIM_BD = EMP.filter((e) => /Business/.test(e.jabatan));
  const orang = (id) => EMP.find((e) => e.id === id);

  // Tahap pipeline + peluang menang (untuk perkiraan nilai tertimbang)
  const TAHAP = [
    ["lead", "Lead", 0.1],
    ["kontak", "Kontak awal", 0.25],
    ["proposal", "Proposal", 0.5],
    ["nego", "Negosiasi", 0.75],
    ["menang", "Menang", 1],
    ["kalah", "Kalah", 0],
  ];
  const namaTahap = (k) => (TAHAP.find((t) => t[0] === k) || [k, k])[1];
  const peluang = (k) => (TAHAP.find((t) => t[0] === k) || [k, k, 0])[2];
  const isAktifDeal = (d) => d.tahap !== "menang" && d.tahap !== "kalah";

  // ---------- Akses data ----------
  const pipeline = () => bstore.get("pipeline", []);
  const jadwal = () => bstore.get("meeting", []);
  const daftarKlien = () => bstore.get("klien", []);
  const simpanPipeline = (a) => bstore.set("pipeline", a);
  const simpanJadwal = (a) => bstore.set("meeting", a);
  const simpanKlien = (a) => bstore.set("klien", a);
  const nextId = (arr) => arr.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const dealById = (id) => pipeline().find((d) => d.id === id) || null;
  const dealKlien = (nama) => pipeline().filter((d) => sama(d.klien, nama));
  const meetingKlien = (nama) => jadwal().filter((m) => sama(m.klien, nama));

  // Deal menang = kontrak. "Klien berjalan" = kontrak yang proyeknya belum ditandai selesai.
  // Inilah yang dibaca HRIS Finance (Anggaran & Utang-Piutang).
  const kontrak = () => pipeline().filter((d) => d.tahap === "menang");
  const klienBerjalan = () => kontrak().filter((d) => d.proyek !== "selesai");

  function pastikanKlien(nama, extra) {
    const n = String(nama || "").trim();
    const list = daftarKlien();
    let k = list.find((x) => sama(x.nama, n));
    if (!k) {
      k = {
        id: nextId(list),
        nama: n,
        industri: "",
        kontak: "",
        telp: "",
        email: "",
        alamat: "",
        catatan: "",
        sejak: tglKey(TODAY),
        ...(extra || {}),
      };
      list.push(k);
      simpanKlien(list);
    }
    return k;
  }

  // Proyek dari portal Creative (hanya dibaca) supaya BD bisa melihat klien yang sedang dikerjakan.
  function proyekCreative() {
    try {
      return JSON.parse(localStorage.getItem("creative_proyek")) || [];
    } catch (e) {
      return [];
    }
  }

  // Piutang klien menurut HRIS Finance (hanya dibaca). nama = null -> semua piutang.
  // ada=false kalau halaman Utang & Piutang belum pernah dibuka (datanya belum dibuat).
  function piutang(nama) {
    let db = null;
    try {
      db = JSON.parse(localStorage.getItem("hris_utangpiutang"));
    } catch (e) {}
    const semua = db && Array.isArray(db.items) ? db.items : [];
    const items = semua
      .filter(
        (i) => i.tipe === "piutang" && (nama == null || sama(i.pihak, nama)),
      )
      .map((i) => {
        const dibayar = (i.bayar || []).reduce((a, b) => a + b.jumlah, 0);
        const sisa = Math.max(0, i.jumlah - dibayar);
        const hari = -selisih(i.tempo); // > 0 = lewat jatuh tempo
        return {
          id: i.id,
          no: i.no,
          dealId: i.dealId,
          jumlah: i.jumlah,
          dibayar,
          sisa,
          tempo: i.tempo,
          telat: sisa > 0 && hari > 0,
          hariTelat: hari,
        };
      });
    const jml = (k) => items.reduce((a, i) => a + i[k], 0);
    return {
      ada: !!db,
      items,
      jumlah: jml("jumlah"),
      dibayar: jml("dibayar"),
      sisa: jml("sisa"),
      telat: items.filter((i) => i.telat).length,
    };
  }

  // Gaya kecil untuk panel "klien berjalan" di halaman HRIS Finance (stylesheet HRIS tidak diubah).
  function pasangGayaKeuangan() {
    if (document.getElementById("kb-css")) return;
    const s = document.createElement("style");
    s.id = "kb-css";
    s.textContent = `
.kb-panel{margin-bottom:18px}
.kb-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px}
.kb-head h3{margin:0}
.kb-proj{padding:12px 0;border-bottom:2px dashed rgba(17,17,17,.15)}
.kb-proj:last-of-type{border-bottom:0}
.kb-ph{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.kb-ph b{display:block;font-size:14px;font-weight:800}
.kb-ph small{display:block;color:var(--mut,#5c5750);font-size:12.5px}
.kb-amt{text-align:right}
.kb-bar{margin:8px 0 6px}
.kb-terms{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.kb-chip{display:inline-flex;gap:6px;align-items:center;font:inherit;font-size:12.5px;font-weight:700;color:inherit;background:#fff;border:2.5px solid var(--ink,#111);border-radius:99px;padding:2px 10px;cursor:pointer;box-shadow:2px 2px 0 var(--ink,#111)}
.kb-chip:hover{background:rgba(17,17,17,.06)}
.kb-btn{font:inherit;font-size:12.5px;font-weight:800;color:var(--ink,#111);background:#ffd23f;border:2.5px solid var(--ink,#111);border-radius:10px;padding:3px 12px;cursor:pointer;box-shadow:2px 2px 0 var(--ink,#111)}
.kb-btn:disabled{opacity:.45;cursor:not-allowed}
.kb-sum{color:var(--mut,#5c5750);font-size:12.5px;margin-top:6px}
.kb-note{color:var(--mut,#5c5750);font-size:12.5px;margin:10px 0 0}
@media(max-width:560px){.kb-amt{text-align:left}}`;
    document.head.appendChild(s);
  }

  // ---------- Data awal (dummy) ----------
  // Pegawai BD diambil dari EMP. Nama klien sengaja sama dengan klien di proyek Creative dan di HRIS Finance.
  function seed() {
    const pic = (TIM_BD[0] || EMP[0]).id;
    const D = (
      id,
      klien,
      kontak,
      layanan,
      nilai,
      tahap,
      hari,
      catatan,
      extra,
    ) => ({
      id,
      klien,
      kontak,
      layanan,
      nilai,
      tahap,
      tutup: plus(hari),
      pic,
      catatan,
      ...(extra || {}),
    });
    const B = { proyek: "berjalan" },
      S = { proyek: "selesai" };
    simpanPipeline([
      D(
        1,
        "Kopi Senja",
        "Ibu Rani",
        "Campaign Ramadan + redesign logo",
        45000000,
        "nego",
        3,
        "Minta diskon paket dua proyek.",
      ),
      D(
        2,
        "Bank Nusa",
        "Pak Hendra",
        "Dokumentasi event kuartalan",
        28000000,
        "proposal",
        6,
        "Menunggu persetujuan anggaran dari divisi marketing.",
      ),
      D(
        3,
        "Gaya Studio",
        "Kak Dinda",
        "Paket reels 3 bulan",
        18000000,
        "proposal",
        9,
        "Proposal revisi kedua dikirim.",
      ),
      D(
        4,
        "Nada Records",
        "Mas Bagas",
        "Video klip single baru",
        35000000,
        "kontak",
        14,
        "Jadwalkan presentasi konsep.",
      ),
      D(
        5,
        "Toko Segar",
        "Bu Maya",
        "Foto katalog musim gugur",
        12000000,
        "lead",
        18,
        "Referensi dari klien lama.",
      ),
      D(
        6,
        "PT Maju Jaya",
        "Pak Teguh",
        "Video profil anak perusahaan",
        30000000,
        "lead",
        25,
        "Baru tanya-tanya lewat WhatsApp.",
      ),
      D(
        7,
        "Batik Lestari",
        "Bu Sekar",
        "Foto produk koleksi baru",
        15000000,
        "menang",
        -2,
        "Deal tertutup, handover ke Creative.",
        B,
      ),
      D(
        8,
        "Hotel Medan Indah",
        "Pak Rudi",
        "Video promosi paket menginap",
        22000000,
        "kalah",
        -5,
        "Memilih vendor lain karena harga.",
      ),
      D(
        9,
        "Kopi Nusantara",
        "Pak Andre",
        "Paket konten 1 bulan",
        12000000,
        "menang",
        -30,
        "Pembayaran dua termin.",
        B,
      ),
      D(
        10,
        "PT Maju Bersama",
        "Bu Lestari",
        "Video company profile",
        18500000,
        "menang",
        -12,
        "Produksi berjalan, rough cut minggu depan.",
        B,
      ),
      D(
        11,
        "Dinas Pariwisata",
        "Pak Surya",
        "Dokumentasi event",
        8000000,
        "menang",
        -40,
        "Event selesai, menunggu pencairan dana.",
        S,
      ),
      D(
        12,
        "Café Senja",
        "Kak Tiara",
        "Foto menu & produk",
        6000000,
        "menang",
        -50,
        "Lunas, klien puas.",
        S,
      ),
    ]);
    const M = (id, judul, klien, hari, mulai, selesai, tempat, extra) => ({
      id,
      judul,
      klien,
      tgl: plus(hari),
      mulai,
      selesai,
      tempat,
      pic,
      catatan: "",
      ...(extra || {}),
    });
    simpanJadwal([
      M(
        1,
        "Negosiasi paket Campaign Ramadan",
        "Kopi Senja",
        1,
        "10:00",
        "11:30",
        "Kafe Kopi Senja",
      ),
      M(
        2,
        "Presentasi proposal dokumentasi event",
        "Bank Nusa",
        3,
        "14:00",
        "15:00",
        "Kantor Bank Nusa",
      ),
      M(
        3,
        "Review proposal paket reels",
        "Gaya Studio",
        5,
        "11:00",
        "12:00",
        "Google Meet",
      ),
      M(
        4,
        "Presentasi konsep video klip",
        "Nada Records",
        10,
        "15:00",
        "16:30",
        "Studio WTX",
      ),
      M(
        5,
        "Serah terima proyek foto batik",
        "Batik Lestari",
        -4,
        "13:00",
        "14:00",
        "Toko Batik Lestari",
        {
          catatan:
            "Klien menyetujui hasil akhir; invoice diteruskan ke Finance.",
        },
      ),
      M(
        6,
        "Kick-off video company profile",
        "PT Maju Bersama",
        -9,
        "10:00",
        "11:00",
        "Kantor PT Maju Bersama",
        { catatan: "Brief disepakati, shooting dua hari." },
      ),
      M(
        7,
        "Follow-up pembayaran termin 2",
        "Kopi Nusantara",
        2,
        "09:30",
        "10:00",
        "Google Meet",
      ),
      M(
        8,
        "Konfirmasi pencairan dana dokumentasi event",
        "Dinas Pariwisata",
        4,
        "13:00",
        "14:00",
        "Kantor Dinas Pariwisata",
      ),
      M(
        9,
        "Review rough cut company profile",
        "PT Maju Bersama",
        7,
        "14:00",
        "15:30",
        "Studio WTX",
      ),
      M(
        10,
        "Perkenalan layanan foto katalog",
        "Toko Segar",
        12,
        "11:00",
        "12:00",
        "Toko Segar",
      ),
    ]);
    const K = (
      id,
      nama,
      industri,
      kontak,
      telp,
      email,
      alamat,
      catatan,
      hari,
    ) => ({
      id,
      nama,
      industri,
      kontak,
      telp,
      email,
      alamat,
      catatan,
      sejak: plus(hari),
    });
    simpanKlien([
      K(
        1,
        "Kopi Senja",
        "Makanan & minuman",
        "Ibu Rani",
        "0812-3000-0101",
        "rani@kopisenja.example",
        "Jl. Pemuda No. 8, Medan",
        "Pemilik kafe, cepat membalas WhatsApp.",
        -75,
      ),
      K(
        2,
        "Bank Nusa",
        "Perbankan",
        "Pak Hendra",
        "0813-3000-0202",
        "hendra@banknusa.example",
        "Jl. Imam Bonjol No. 21, Medan",
        "Keputusan lewat divisi marketing.",
        -60,
      ),
      K(
        3,
        "Gaya Studio",
        "Fashion",
        "Kak Dinda",
        "0821-3000-0303",
        "dinda@gayastudio.example",
        "Jl. Ringroad No. 5, Medan",
        "",
        -45,
      ),
      K(
        4,
        "Nada Records",
        "Musik",
        "Mas Bagas",
        "0822-3000-0404",
        "bagas@nadarecords.example",
        "Jl. Gatot Subroto No. 33, Medan",
        "Suka konsep sinematik.",
        -30,
      ),
      K(
        5,
        "Toko Segar",
        "Ritel",
        "Bu Maya",
        "0852-3000-0505",
        "maya@tokosegar.example",
        "Jl. Sisingamangaraja No. 12, Medan",
        "Referensi dari klien lama.",
        -20,
      ),
      K(
        6,
        "PT Maju Jaya",
        "Korporasi",
        "Pak Teguh",
        "0853-3000-0606",
        "teguh@majujaya.example",
        "Kawasan Industri Medan (KIM) II",
        "",
        -15,
      ),
      K(
        7,
        "Batik Lestari",
        "Fashion",
        "Bu Sekar",
        "0811-3000-0707",
        "sekar@batiklestari.example",
        "Jl. Kapten Muslim No. 40, Medan",
        "Pelanggan baru, potensi proyek lanjutan.",
        -50,
      ),
      K(
        8,
        "Hotel Medan Indah",
        "Perhotelan",
        "Pak Rudi",
        "0812-3000-0808",
        "rudi@hotelmedanindah.example",
        "Jl. Diponegoro No. 2, Medan",
        "Memilih vendor lain; coba dekati lagi kuartal depan.",
        -40,
      ),
      K(
        9,
        "Kopi Nusantara",
        "Makanan & minuman",
        "Pak Andre",
        "0813-3000-0909",
        "andre@kopinusantara.example",
        "Jl. Asia No. 17, Medan",
        "",
        -70,
      ),
      K(
        10,
        "PT Maju Bersama",
        "Korporasi",
        "Bu Lestari",
        "0821-3000-1010",
        "lestari@majubersama.example",
        "Jl. Sudirman No. 9, Medan",
        "Pengambil keputusan: Direktur Umum.",
        -35,
      ),
      K(
        11,
        "Dinas Pariwisata",
        "Pemerintah",
        "Pak Surya",
        "0822-3000-1111",
        "surya@dispar.example",
        "Jl. Diponegoro No. 30, Medan",
        "Pencairan dana mengikuti siklus anggaran daerah.",
        -90,
      ),
      K(
        12,
        "Café Senja",
        "Makanan & minuman",
        "Kak Tiara",
        "0852-3000-1212",
        "tiara@cafesenja.example",
        "Jl. Setia Budi No. 3, Medan",
        "",
        -100,
      ),
    ]);
    bstore.set("seed", VERSI_SEED);
    bstore.set("minggu", mingguKe(tglKey(TODAY)));
  }

  // ---------- Seed mingguan ----------
  const tambah = (s, n) => {
    const d = parseTgl(s);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  // Nomor minggu (Senin–Minggu) dan tanggal Senin-nya
  const mingguKe = (s) => {
    const d = parseTgl(s);
    return Math.floor(
      (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 3) / 7,
    );
  };
  const senin = (w) => {
    const u = new Date((w * 7 - 3) * 864e5);
    return tglKey(
      new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()),
    );
  };
  const hashNama = (s) =>
    [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
  const pilih = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const bulatkan = (n, k = 500000) => Math.round(n / k) * k;
  const hariKerja = (s) => {
    const d = parseTgl(s);
    if (d.getDay() === 6) return tambah(s, 2);
    if (d.getDay() === 0) return tambah(s, 1);
    return s;
  };

  const AWAL = {
    Warung: "Makanan & minuman",
    Kedai: "Makanan & minuman",
    Resto: "Makanan & minuman",
    Toko: "Ritel",
    Butik: "Fashion",
    Studio: "Kreatif",
    Galeri: "Kreatif",
    Klinik: "Kesehatan",
    Hotel: "Perhotelan",
    Travel: "Pariwisata",
    Sekolah: "Pendidikan",
    Bengkel: "Otomotif",
  };
  const AKHIR = [
    "Bintang",
    "Harapan",
    "Mitra Jaya",
    "Sumber Rejeki",
    "Nusantara",
    "Karya",
    "Prima",
    "Sinar",
    "Lestari",
    "Cahaya",
    "Berkah",
    "Anugerah",
  ];
  const LAYANAN = [
    ["Foto produk", 6e6, 15e6],
    ["Video promosi", 15e6, 40e6],
    ["Dokumentasi event", 8e6, 30e6],
    ["Paket konten media sosial", 12e6, 30e6],
    ["Video company profile", 18e6, 45e6],
    ["Paket reels 3 bulan", 12e6, 25e6],
  ];
  const KONTAK = [
    "Ibu Wulan",
    "Pak Darma",
    "Bu Citra",
    "Kak Rafi",
    "Pak Hasan",
    "Bu Nina",
    "Mas Dedi",
    "Kak Sari",
    "Pak Joko",
    "Bu Elisa",
  ];
  const SUMBER = [
    "Referensi klien lama.",
    "Menghubungi lewat Instagram.",
    "Masuk lewat WhatsApp.",
    "Bertemu di acara networking.",
    "Rekomendasi mitra vendor.",
  ];
  const SLOT = [
    ["09:00", "10:00"],
    ["10:00", "11:30"],
    ["13:00", "14:00"],
    ["14:00", "15:30"],
    ["15:30", "16:30"],
  ];

  // Satu minggu simulasi (t = tanggal Senin minggu itu). Mengubah pipeline, meeting, dan klien.
  function simMingguBD(w, ring) {
    const t = senin(w),
      r = rng(w * 7919 + 101),
      pic = (TIM_BD[0] || EMP[0]).id,
      deals = pipeline(),
      mts = jadwal(),
      klien = daftarKlien();
    let menangMinggu = 0;
    const baruMenang = [];

    deals.forEach((d) => {
      if (isAktifDeal(d)) {
        const x = r(),
          pMaju = { lead: 0.4, kontak: 0.35, proposal: 0.35, nego: 0.4 }[
            d.tahap
          ],
          next = { lead: "kontak", kontak: "proposal", proposal: "nego" }[
            d.tahap
          ];
        if (x < pMaju) {
          if (d.tahap === "nego") {
            if (menangMinggu < 1) {
              d.tahap = "menang";
              d.proyek = "berjalan";
              d.tutup = tambah(t, Math.floor(r() * 5));
              menangMinggu++;
              baruMenang.push(d);
              ring.menang++;
            }
          } else {
            d.tahap = next;
            d.tutup = tambah(t, 10 + Math.floor(r() * 18));
            ring.maju++;
          }
        } else if (x > 0.93 || (d.tutup < tambah(t, -14) && x > 0.75)) {
          d.tahap = "kalah";
          d.tutup = tambah(t, Math.floor(r() * 5));
          ring.kalah++;
        } else if (d.tutup < t) d.tutup = tambah(t, 7 + Math.floor(r() * 14));
      } else if (
        d.tahap === "menang" &&
        d.proyek !== "selesai" &&
        d.tutup <= tambah(t, -35) &&
        r() < 0.5
      ) {
        d.proyek = "selesai";
        ring.selesai++;
      }
    });

    // lead baru (1–2 per minggu) dari klien baru atau klien lama yang sedang tidak punya deal aktif
    const nBaru = 1 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < nBaru; i++) {
      const lama = klien.filter(
        (k) =>
          !deals.some((d) => sama(d.klien, k.nama) && isAktifDeal(d)) &&
          deals.some((d) => sama(d.klien, k.nama) && d.tahap === "menang"),
      );
      let nama, awal;
      if (lama.length && r() < 0.3) nama = pilih(r, lama).nama;
      else {
        for (let c = 0; c < 30; c++) {
          awal = pilih(r, Object.keys(AWAL));
          nama = awal + " " + pilih(r, AKHIR);
          if (!klien.some((k) => sama(k.nama, nama))) break;
        }
      }
      if (deals.some((d) => sama(d.klien, nama) && isAktifDeal(d))) continue;
      const [lay, lo, hi] = pilih(r, LAYANAN),
        kontak = pilih(r, KONTAK);
      if (!klien.some((k) => sama(k.nama, nama))) {
        klien.push({
          id: nextId(klien),
          nama,
          industri: AWAL[awal] || "",
          kontak,
          telp:
            "08" +
            (11 + Math.floor(r() * 40)) +
            "-3" +
            String(Math.floor(r() * 1e3)).padStart(3, "0") +
            "-" +
            String(Math.floor(r() * 1e4)).padStart(4, "0"),
          email: nama.toLowerCase().replace(/[^a-z]+/g, "") + "@contoh.example",
          alamat: "Medan",
          catatan: "",
          sejak: tambah(t, Math.floor(r() * 5)),
        });
      }
      deals.push({
        id: nextId(deals),
        klien: nama,
        kontak: (klien.find((k) => sama(k.nama, nama)) || {}).kontak || kontak,
        layanan: lay,
        nilai: bulatkan(lo + r() * (hi - lo)),
        tahap: "lead",
        tutup: tambah(t, 14 + Math.floor(r() * 21)),
        pic,
        catatan: pilih(r, SUMBER),
      });
      ring.lead++;
    }

    // meeting: tiap deal yang sedang digarap, kick-off untuk yang baru menang, review proyek berjalan
    const buatMeeting = (judul, namaKlien, tgl0, tempat) => {
      let tg = hariKerja(tgl0),
        slot;
      for (let c = 0; c < 6; c++) {
        slot = SLOT[Math.floor(r() * SLOT.length)];
        if (
          !mts.some(
            (m) =>
              m.pic === pic &&
              m.tgl === tg &&
              m.mulai < slot[1] &&
              slot[0] < m.selesai,
          )
        )
          break;
        if (c === 5) tg = hariKerja(tambah(tg, 1));
      }
      mts.push({
        id: nextId(mts),
        judul,
        klien: namaKlien,
        tgl: tg,
        mulai: slot[0],
        selesai: slot[1],
        tempat,
        pic,
        catatan: "",
      });
      ring.meeting++;
    };
    deals.forEach((d) => {
      const adaNanti = mts.some((m) => sama(m.klien, d.klien) && m.tgl >= t);
      if (
        ["kontak", "proposal", "nego"].includes(d.tahap) &&
        !adaNanti &&
        r() < 0.7
      )
        buatMeeting(
          {
            kontak: "Presentasi layanan",
            proposal: "Presentasi proposal",
            nego: "Negosiasi paket",
          }[d.tahap] +
            " " +
            d.layanan.toLowerCase(),
          d.klien,
          tambah(t, 1 + Math.floor(r() * 9)),
          pilih(r, ["Google Meet", "Kantor " + d.klien, "Studio WTX"]),
        );
      else if (baruMenang.includes(d))
        buatMeeting(
          "Kick-off proyek " + d.layanan.toLowerCase(),
          d.klien,
          tambah(d.tutup, 3),
          "Studio WTX",
        );
      else if (
        d.tahap === "menang" &&
        d.proyek !== "selesai" &&
        !adaNanti &&
        r() < 0.3
      )
        buatMeeting(
          "Review progres " + d.layanan.toLowerCase(),
          d.klien,
          tambah(t, 2 + Math.floor(r() * 6)),
          "Google Meet",
        );
    });

    // rapikan: deal kalah > 60 hari dan meeting > 75 hari dibuang supaya data tidak menumpuk
    simpanPipeline(
      deals.filter((d) => !(d.tahap === "kalah" && d.tutup < tambah(t, -60))),
    );
    simpanJadwal(mts.filter((m) => m.tgl >= tambah(t, -75)));
    simpanKlien(klien);
  }

  // Kejar semua minggu yang terlewat sejak terakhir data diperbarui
  function majuMinggu() {
    if (!SEED_MINGGUAN) return;
    const now = mingguKe(tglKey(TODAY)),
      last = bstore.get("minggu", null);
    if (last == null) return bstore.set("minggu", now);
    if (last >= now) return;
    const ring = {
      minggu: now,
      lead: 0,
      maju: 0,
      menang: 0,
      kalah: 0,
      selesai: 0,
      meeting: 0,
    };
    for (let w = Math.max(last + 1, now - MAKS_KEJAR); w <= now; w++)
      simMingguBD(w, ring);
    bstore.set("minggu", now);
    bstore.set("ringkasan", ring);
  }

  // Teks pendek untuk subjudul halaman
  function infoMinggu() {
    const now = mingguKe(tglKey(TODAY)),
      rg = bstore.get("ringkasan", null),
      ts = parseTgl(senin(now));
    let t =
      "data diperbarui tiap minggu · minggu ini mulai " +
      HARI[ts.getDay()] +
      ", " +
      ts.getDate() +
      " " +
      BLN[ts.getMonth()].slice(0, 3);
    if (rg && rg.minggu === now) {
      const b = [];
      if (rg.lead) b.push(rg.lead + " lead baru");
      if (rg.maju) b.push(rg.maju + " deal maju");
      if (rg.menang) b.push(rg.menang + " menang");
      if (rg.kalah) b.push(rg.kalah + " kalah");
      if (rg.selesai) b.push(rg.selesai + " proyek selesai");
      if (b.length) t += " · pembaruan: " + b.join(", ");
    }
    return t;
  }

  // Biaya anggaran per proyek (dari HRIS Finance, hanya dibaca)
  function anggaranProyek(dealId) {
    let db = null;
    try {
      db = JSON.parse(localStorage.getItem("hris_anggaran"));
    } catch (e) {}
    const its = ((db && db.items) || []).filter(
      (i) => i.dealId === dealId && i.status !== "ditolak",
    );
    const ids = new Set(its.map((i) => i.id));
    return {
      diajukan: its.reduce((a, i) => a + i.jumlah, 0),
      disetujui: its
        .filter((i) => i.status === "disetujui")
        .reduce((a, i) => a + i.jumlah, 0),
      terpakai: ((db && db.pakai) || [])
        .filter((p) => ids.has(p.aid))
        .reduce((a, p) => a + p.jumlah, 0),
    };
  }

  // Data demo versi lama (tanpa klien & proyek berjalan) diganti sekali dengan data baru.
  if (bstore.get("seed") !== VERSI_SEED) seed();
  majuMinggu();

  // Pastikan setiap klien di pipeline/meeting punya catatan di Daftar klien.
  pipeline().forEach((d) => pastikanKlien(d.klien, { kontak: d.kontak || "" }));
  jadwal().forEach((m) => pastikanKlien(m.klien));

  window.BD = {
    bstore,
    plus,
    selisih,
    tgl,
    sama,
    TIM_BD,
    orang,
    TAHAP,
    namaTahap,
    peluang,
    isAktifDeal,
    pipeline,
    jadwal,
    daftarKlien,
    simpanPipeline,
    simpanJadwal,
    simpanKlien,
    nextId,
    dealById,
    dealKlien,
    meetingKlien,
    kontrak,
    klienBerjalan,
    pastikanKlien,
    proyekCreative,
    piutang,
    pasangGayaKeuangan,
    tambah,
    mingguKe,
    senin,
    hashNama,
    pilih,
    bulatkan,
    hariKerja,
    infoMinggu,
    anggaranProyek,
    majuMinggu,
    SEED_MINGGUAN,
  };
})();
