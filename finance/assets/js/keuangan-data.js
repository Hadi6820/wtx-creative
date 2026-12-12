// Mesin data keuangan HRIS WTX (dipakai bersama oleh semua halaman keuangan).
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, <script halaman>
// Memakai dari file lain: EMP, TODAY, BLN, MIN_YEAR, rng(), hitungSlip(), statusSlip() (payroll.js) · store, pad2(), tglKey(), parseTgl() (hris.js) · BD (bd-data.js, opsional)
//
// Isinya:
//   1. SEED  : data demo acak (rng tetap per bulan) dari Januari MIN_YEAR sampai bulan ini untuk Anggaran (per divisi), Utang & Piutang (invoice pelanggan + tagihan tetap),
//              dan Kas. Tidak ada data statis; bulan yang sudah dibuat dicatat supaya tidak dobel.
//   2. JURNAL: semua transaksi diubah jadi jurnal berpasangan (debit = kredit) oleh KEU.jurnal().
//   3. LAPORAN: labaRugi, neraca, arusKas, bukuBesar, neracaSaldo, mutasiKas, saldoKas (semua dihitung dari jurnal yang sama, jadi selalu cocok).
// Bagan akun sengaja dibuat sederhana (gaya MYOB dasar) dan seluruh nama akun memakai bahasa Indonesia:
// Kas di Bank, Kas Kecil, Piutang Usaha, Utang Usaha, Modal Awal, Dividen, Pendapatan Jasa, dan beberapa akun beban.
// Laba rugi: laba sebelum pajak penghasilan dihitung dulu, lalu dikurangi Beban Pajak Penghasilan menjadi laba bersih.
// Dividen: diambil pemilik setiap tutup buku (per tahun) dari laba ditahan, hanya jika laba bersih aman dan dana cadangan operasional tersisih (aturanDividen).
// Kunci localStorage (lewat store): hris_anggaran, hris_utangpiutang, hris_kasbank.
// Jika VERSI dinaikkan, data lama dibuang dan dibuat ulang otomatis.
(() => {
  if (typeof store === "undefined" || typeof EMP === "undefined") return;

  // ---------- Pengaturan (ubah di sini) ----------
  const VERSI = 13; // dinaikkan: rekening bank dihapus (hanya Kas), bagan akun disederhanakan
  const SEED_DEMO = true; // false = mulai kosong (tidak ada data acak)
  const MODAL_AWAL = 250000000; // setoran modal awal (Januari), masuk ke Kas
  const SKALA_HARGA = 2.2; // pengali nominal invoice acak (naikkan/turunkan untuk mengatur laba demo)
  const INVOICE_PER_BULAN = [0, 0]; // 0 = tidak ada invoice acak; tagihan hanya dari deal Menang di pipeline BD + tagihan tetap bulanan
  const MAKS_TELAT_DEMO = 30; // data demo: invoice pelanggan paling lama telat sekian hari (tidak ada tunggakan yang lebih tua dari ini)
  const PLAFON_BIAYA = 0.4; // sama dengan anggaran.js
  const CADANGAN_BULAN = 3; // dana cadangan operasional yang harus tersisa di kas setelah dividen = sekian bulan beban tahun buku terakhir
  const PENYETUJU = ["CEO", "Head of Finance"];
  const DIVISI = ["Creative", "Business Development", "HR", "IT", "Finance"];
  const BDX = window.BD || null;
  const FIN_ID = (EMP.find((e) => /Finance/.test(e.jabatan)) || EMP[0]).id;

  // ---------- Bagan akun ----------
  const A = {
    // Aset lancar
    kas: ["1-1100", "Kas di Bank"],
    kasKecil: ["1-1150", "Kas Kecil"],
    piutang: ["1-1200", "Piutang Usaha"],
    perlengkapan: ["1-1300", "Perlengkapan"],
    // Aset tetap
    peralatan: ["1-2100", "Peralatan"],
    akumPeralatan: ["1-2200", "Akumulasi Penyusutan Peralatan"],
    // Pendukung (wajib agar jurnal seimbang)
    utang: ["2-1100", "Utang Usaha"],
    modal: ["3-1100", "Modal Awal"],
    dividen: ["3-1200", "Dividen"], // pengurang ekuitas; hanya boleh diambil setelah tutup buku (lihat aturanDividen)
    pendapatan: ["4-1100", "Pendapatan Jasa"],
    pendapatanLain: ["4-2100", "Pendapatan Lain-lain"],
    // PPN (aktif hanya jika ada PPN pada data input)
    ppnMasukan: ["1-1400", "PPN Masukan"],
    ppnKeluaran: ["2-1200", "PPN Keluaran"],
    utangPpn: ["2-1300", "Utang PPN"],
    // Beban
    gaji: ["6-1100", "Beban Gaji & Tunjangan"],
    pph21: ["6-1200", "Beban Pajak Penghasilan"], // dipisah dari beban usaha di laporan laba rugi
    operasional: ["6-2100", "Beban Operasional"],
    sewa: ["6-2300", "Beban Sewa"],
    lisensi: ["6-2350", "Beban Lisensi"],
    iklan: ["6-2500", "Beban Iklan"],
    bank: ["6-2700", "Beban Service Bank"],
    asuransi: ["6-2800", "Beban Asuransi"],
    penyusutan: ["6-3100", "Beban Penyusutan"],
  };
  const MASA_PAKAI_BULAN = 60; // penyusutan peralatan garis lurus 5 tahun
  const PPN_KODE = [A.ppnKeluaran[0], A.ppnMasukan[0], A.utangPpn[0]];

  // Pemakaian anggaran -> akun sesuai judul/kategori
  function akunBeban(judul, kategori) {
    if (/asuransi|medical/i.test(judul)) return A.asuransi;
    if (kategori === "Sewa & Lisensi")
      return /sewa/i.test(judul) ? A.sewa : A.lisensi;
    if (kategori === "Marketing") return A.iklan;
    if (kategori === "Penggajian") return A.gaji;
    if (kategori === "Peralatan") return A.perlengkapan; // aset (Perlengkapan)
    return A.operasional;
  }
  const SEMUA_AKUN = Object.values(A).sort((x, y) => x[0].localeCompare(y[0]));
  const jenisAkun = (kode) =>
    ({
      1: "aset",
      2: "liabilitas",
      3: "ekuitas",
      4: "pendapatan",
      5: "beban",
      6: "beban",
    })[kode[0]];
  const sisiNormal = (kode) =>
    kode === A.akumPeralatan[0]
      ? "k"
      : kode === A.dividen[0] || /^[156]/.test(kode)
        ? "d"
        : "k";

  // ---------- Helper ----------
  // ID deterministik: dua browser yang membuat data periode yang sama menghasilkan ID yang sama,
  // sehingga penggabungan di database tidak menggandakan data.
  let _uidP = "x",
    _uidN = 0;
  const mulaiUid = (p) => {
    _uidP = p;
    _uidN = 0;
  };
  const uid = () => _uidP + "-" + (++_uidN).toString(36);
  const perKey = (y, m) => y + "-" + pad2(m + 1);
  const hariDlm = (y, m) => new Date(y, m + 1, 0).getDate();
  const hariIni = () => tglKey(TODAY);
  const tambahHari = (s, n) => {
    const d = parseTgl(s);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  const pil = (r, a) => a[Math.floor(r() * a.length)];
  const lantai = (n, k) => Math.floor(n / k) * k;
  const bulatK = (n, k) => Math.round(n / k) * k;
  const iso = (tgl, jam = 9) => {
    const d = parseTgl(tgl);
    d.setHours(jam, 0, 0, 0);
    return d.toISOString();
  };
  const adaBulan = (y, m) =>
    y === TODAY.getFullYear() && m === TODAY.getMonth();
  const bulanSeed = () => {
    const o = [];
    for (let y = MIN_YEAR; y <= TODAY.getFullYear(); y++)
      for (let m = 0; m < 12; m++) {
        if (y === TODAY.getFullYear() && m > TODAY.getMonth()) break;
        o.push([y, m]);
      }
    return o;
  };
  const ambil = (kunci) => store.get(kunci, null) || {};
  const muat = (kunci, kosong) => {
    const d = store.get(kunci, null);
    return d && d.ver === VERSI ? d : kosong();
  };
  const namaEmp = (id) => (EMP.find((e) => e.id === id) || {}).nama || "—";

  // ====================================================================================================
  // 1. SEED: UTANG & PIUTANG (invoice pelanggan + tagihan tetap)
  // ====================================================================================================
  // Klien invoice acak diambil dari Daftar klien BD supaya nama selalu sama dengan di BD.
  // Cadangan dipakai jika bd-data.js belum dimuat.
  const KLIEN_CADANGAN = [
    "Kelana Roastery",
    "Elarion Trust Bank",
    "Vireo Atelier",
    "Kasetta Records",
    "Verdant Mart",
    "Halcyon Group",
    "Wastra Kawung",
    "Grand Aurelia Hotel",
    "Tandem Coffee Lab",
    "Mandala Kinetik",
    "Dinas Pariwisata Sumut",
    "Meja Sembilan",
  ];
  const daftarKlienBD = () => {
    const l =
      BDX && BDX.daftarKlien ? BDX.daftarKlien().map((k) => k.nama) : [];
    return l.length ? l : KLIEN_CADANGAN;
  };
  // Klien invoice acak = klien yang sudah pernah menang di BD (repeat order), bukan prospek/klien hantu
  const klienRepeat = () => {
    const n =
      BDX && BDX.kontrak ? [...new Set(BDX.kontrak().map((d) => d.klien))] : [];
    return n.length ? n : daftarKlienBD();
  };
  // Jadwal shooting Creative (hanya dibaca) untuk menentukan bulan dengan biaya shooting luar
  const bacaShoot = () => {
    try {
      return JSON.parse(localStorage.getItem("creative_shoot")) || [];
    } catch (e) {
      return [];
    }
  };
  // [layanan, [[deskripsi, qty min, qty maks, harga min, harga maks], ...]]
  const LAYANAN = [
    [
      "Video company profile",
      [
        ["Pra-produksi & konsep", 1, 1, 3000000, 6000000],
        ["Produksi video (per hari)", 1, 2, 6000000, 9000000],
        ["Editing & color grading", 1, 1, 4000000, 9000000],
      ],
    ],
    [
      "Foto produk",
      [
        ["Sesi foto produk (per hari)", 1, 3, 3000000, 4500000],
        ["Retouch (per foto)", 15, 30, 80000, 150000],
      ],
    ],
    [
      "Konten media sosial bulanan",
      [
        ["Paket konten feed & reels", 1, 1, 9000000, 16000000],
        ["Content planning & caption", 1, 1, 2000000, 4000000],
      ],
    ],
    [
      "Dokumentasi event",
      [
        ["Foto & video event (per hari)", 1, 2, 5000000, 9000000],
        ["Highlight video", 1, 1, 3000000, 6000000],
      ],
    ],
    [
      "Iklan video (TVC)",
      [
        ["Produksi iklan", 1, 1, 15000000, 28000000],
        ["Talent & properti", 1, 1, 3000000, 8000000],
        ["Editing & finishing", 1, 1, 4000000, 8000000],
      ],
    ],
    [
      "Fotografi arsitektur & interior",
      [
        ["Sesi pemotretan (per hari)", 1, 2, 4000000, 7000000],
        ["Editing foto (per foto)", 20, 40, 100000, 175000],
      ],
    ],
  ];
  // Tagihan tetap bulanan (utang). Kantor, kendaraan, dan seluruh peralatan milik sendiri -> tidak ada vendor sewa.
  // Gaji karyawan dicatat dari payroll (lihat susunDasar), bukan dari daftar ini.
  // [pihak, keterangan, kode nomor, jumlah min, jumlah maks, tanggal terbit, jatuh tempo (hari setelah terbit)]
  const TAGIHAN_TETAP = [
    ["PLN (Listrik)", "Tagihan listrik kantor", "PLN", 2000000, 3500000, 5, 20],
    ["PDAM (Air)", "Tagihan air kantor", "PDAM", 200000, 500000, 5, 20],
    [
      "BizIndi",
      "Tagihan internet/WiFi bulanan",
      "BizIndi",
      500000,
      750000,
      5,
      20,
    ],
  ];
  // Termin proyek: porsi DP mengikuti aturan di bd-data.js (min 50%); tenggat dihitung oleh tempoTermin()
  const DP_PORSI = BDX && BDX.ATURAN ? BDX.ATURAN.dpMin : 0.5;
  const TERMIN = [
    ["DP", DP_PORSI],
    ["Pelunasan", 1 - DP_PORSI],
  ];
  const dpTempoHari = () => (BDX && BDX.ATURAN ? BDX.ATURAN.dpTempoHari : 7);
  const batasTempoPelunasan = (n) =>
    BDX && BDX.batasTempo ? BDX.batasTempo(n) : 30;
  // Jatuh tempo termin: DP = hari menang + batas DP. Pelunasan = hari proyek selesai + tempoHari (15–30 hari).
  // Selama proyek belum selesai, tenggat pelunasan belum berlaku (diset ke depan supaya tidak tampil terlambat).
  const tempoTermin = (d, nama) => {
    if (nama === "DP") return tambahHari(d.tutup, dpTempoHari());
    const th = batasTempoPelunasan(d.tempoHari);
    return d.proyek === "selesai" && d.tglSelesai
      ? tambahHari(d.tglSelesai, th)
      : tambahHari(hariIni(), th);
  };

  function genUP(up, y, m) {
    mulaiUid("up" + y + "-" + m);
    // ...isi lama...
    const r = rng(y * 7919 + m * 104729 + 101),
      akhir = adaBulan(y, m) ? TODAY.getDate() : hariDlm(y, m),
      hi = hariIni(),
      pool = klienRepeat();
    const tg = (d) => tglKey(new Date(y, m, Math.min(Math.max(d, 1), akhir)));
    const off = (a, b) => Math.floor(a + r() * (b - a + 1));
    const bayar = (tgl, jumlah, cat, metode) => ({
      id: uid(),
      tgl,
      jumlah,
      metode,
      cat,
      oleh: FIN_ID,
    });
    // pembayaran yang tanggalnya belum tiba disimpan di "tunda", lalu dicairkan oleh cairkanTunda()
    const catatBayar = (it, p) => (p.tgl > hi ? it.tunda : it.bayar).push(p);

    // --- invoice pelanggan di luar kontrak pipeline (repeat order), ditandai lepas:true ---
    const nInv =
      INVOICE_PER_BULAN[0] +
      Math.floor(r() * (INVOICE_PER_BULAN[1] - INVOICE_PER_BULAN[0] + 1));
    for (let i = 0; i < nInv; i++) {
      const klien = pil(r, pool),
        lay = pil(r, LAYANAN);
      const lines = [];
      lay[1].forEach((l, idx) => {
        if (idx > 0 && r() < 0.25) return;
        const [desk, q0, q1, h0, h1] = l;
        lines.push({
          desk,
          qty: q0 + Math.floor(r() * (q1 - q0 + 1)),
          harga: bulatK((h0 + r() * (h1 - h0)) * SKALA_HARGA, 50000),
        });
      });
      const total = lines.reduce((a, l) => a + l.qty * l.harga, 0),
        jt = r() < 0.6 ? 30 : 14,
        tgl = tg(1 + Math.floor(r() * 26)),
        it = {
          id: uid(),
          tipe: "piutang",
          pihak: klien,
          no:
            "INV/" +
            y +
            "/" +
            pad2(m + 1) +
            "/" +
            String(i + 1).padStart(3, "0"),
          tgl,
          tempo: tambahHari(tgl, jt),
          jumlah: total,
          ppn: 0,
          ket: lay[0],
          oleh: FIN_ID,
          lepas: true,
          inv: { items: lines, subtotal: total, ppn: 0, diskon: 0 },
          bayar: [],
          tunda: [],
        };
      const mode = r(),
        rencana = [];
      if (mode < 0.5) rencana.push([off(jt - 8, jt + 8), 1, "Pelunasan"]);
      else if (mode < 0.75)
        rencana.push(
          [off(1, 5), 0.5, "DP"],
          [off(jt - 8, jt + 8), 0.5, "Pelunasan"],
        );
      else {
        // telat bayar: cicilan dulu (atau belum sama sekali), kebanyakan akhirnya dilunasi paling lama MAKS_TELAT_DEMO hari setelah jatuh tempo
        if (mode < 0.9) rencana.push([off(jt, jt + 10), 0.5, "Cicilan"]);
        if (r() < 0.75)
          rencana.push([off(jt + 10, jt + MAKS_TELAT_DEMO), 1, "Pelunasan"]);
      }
      let terbayar = 0;
      rencana.forEach(([dh, porsi, cat]) => {
        const t = tambahHari(tgl, dh);
        const jml =
          cat === "Pelunasan" && terbayar > 0
            ? total - terbayar
            : porsi === 1
              ? total
              : Math.round((total * porsi) / 1000) * 1000;
        catatBayar(
          it,
          bayar(t, jml, cat, r() < 0.85 ? "Transfer bank" : "QRIS"),
        );
        terbayar += jml;
      });
      // invoice yang sudah lewat jatuh tempo lebih dari MAKS_TELAT_DEMO hari tidak dibiarkan menunggak: dilunasi di rentang itu
      if (terbayar < total && it.tempo < tambahHari(hi, -MAKS_TELAT_DEMO)) {
        const terakhir = [...it.bayar, ...it.tunda].reduce(
          (a, b) => (b.tgl > a ? b.tgl : a),
          tgl,
        );
        let t = tambahHari(it.tempo, off(5, MAKS_TELAT_DEMO));
        if (t < terakhir) t = terakhir;
        catatBayar(
          it,
          bayar(
            t,
            total - terbayar,
            "Pelunasan",
            r() < 0.85 ? "Transfer bank" : "QRIS",
          ),
        );
        terbayar = total;
      }
      up.items.push(it);
    }

    // --- tagihan tetap bulanan (utang): listrik, air, internet/WiFi ---
    // Selalu dibayar sebelum jatuh tempo; pembayaran yang tanggalnya belum tiba masuk "tunda".
    TAGIHAN_TETAP.forEach(([pihak, ket, kode, lo, hiJml, hTerbit, jtTetap]) => {
      const tgl = tg(hTerbit),
        jumlah = lo === hiJml ? lo : bulatK(lo + r() * (hiJml - lo), 10000),
        it = {
          id: uid(),
          tipe: "utang",
          pihak,
          no: "TGH-" + kode + "-" + y + pad2(m + 1),
          tgl,
          tempo: tambahHari(tgl, jtTetap),
          jumlah,
          ket,
          oleh: FIN_ID,
          bayar: [],
          tunda: [],
        };
      const tBayar = tambahHari(tgl, off(3, jtTetap - 2));
      catatBayar(it, bayar(tBayar, jumlah, "Lunas", "Transfer bank"));
      up.items.push(it);
    });
  }

  // Cairkan pembayaran terencana yang tanggalnya sudah tiba (dipanggil tiap halaman dibuka). true jika ada perubahan.
  function cairkanTunda(up) {
    const hi = hariIni();
    let ubah = false;
    (up.items || []).forEach((it) => {
      if (!it.tunda || !it.tunda.length) return;
      const siap = it.tunda.filter((p) => p.tgl <= hi);
      if (!siap.length) return;
      it.tunda = it.tunda.filter((p) => p.tgl > hi);
      siap.sort((a, b) => a.tgl.localeCompare(b.tgl));
      siap.forEach((p) => {
        const sisa =
          it.jumlah - (it.bayar || []).reduce((a, b) => a + b.jumlah, 0);
        if (sisa <= 0) return; // sudah dilunasi manual
        it.bayar.push({ ...p, jumlah: Math.min(p.jumlah, sisa) });
      });
      ubah = true;
    });
    return ubah;
  }

  // Deal "Menang" di pipeline BD -> tagihan per termin (DP + pelunasan). Mengubah `up` di tempat; true jika ada perubahan.
  const jumlahTermin = (d, i) => {
    const hitung = (k) => Math.round(d.nilai * TERMIN[k][1]);
    if (i < TERMIN.length - 1) return hitung(i);
    let sisa = d.nilai;
    for (let k = 0; k < i; k++) sisa -= hitung(k);
    return sisa;
  };
  // Rencana pembayaran satu termin (acak tetap per deal). Aturan:
  //  - DP wajib masuk (min 50% dari nilai kontrak) paling lambat batas DP (default 7 hari) setelah deal menang.
  //  - Pelunasan baru dibayar setelah proyek selesai: 85% tepat waktu (maks 15–30 hari setelah selesai), 15% telat 1–10 hari.
  // null = belum ada pembayaran yang direncanakan (mis. proyek belum selesai).
  const rencanaBayarTermin = (d, nama, i) => {
    const rr = rng(d.id * 131 + i * 17 + 5),
      metode = rr() < 0.85 ? "Transfer bank" : "QRIS",
      jml = jumlahTermin(d, i);
    if (nama === "DP")
      return {
        t: tambahHari(d.tutup, 1 + Math.floor(rr() * dpTempoHari())),
        jml,
        cat: "DP",
        metode,
      };
    if (d.proyek !== "selesai" || !d.tglSelesai) return null;
    const th = batasTempoPelunasan(d.tempoHari),
      tepat = rr() < 0.85,
      t = tepat
        ? tambahHari(d.tglSelesai, 2 + Math.floor(rr() * (th - 1)))
        : tambahHari(d.tglSelesai, th + 1 + Math.floor(rr() * 10));
    return { t, jml, cat: "Lunas", metode };
  };

  function sinkronBD(up) {
    if (!BDX) return false;
    const dibayar = (it) => (it.bayar || []).reduce((a, b) => a + b.jumlah, 0);
    const deals = BDX.kontrak(),
      ids = new Set(deals.map((d) => d.id)),
      hi = hariIni();
    let ubah = false;
    if (!Array.isArray(up.abaikan)) up.abaikan = [];
    up.items = up.items.filter((it) => {
      if (it.tipe !== "piutang" || !it.dealId || ids.has(it.dealId))
        return true;
      ubah = true;
      if (it.bayar.length) {
        it.asalDealId = it.dealId;
        it.dealId = null;
        return true;
      }
      return false;
    });
    up.abaikan = up.abaikan.filter((k) => ids.has(+k.split(":")[0]));
    deals.forEach((d) =>
      TERMIN.forEach(([nama], i) => {
        let it = up.items.find(
          (x) => x.tipe === "piutang" && x.dealId === d.id && x.termin === nama,
        );
        // deal yang dimenangkan lagi: pakai tagihan lamanya, jangan buat baru
        if (!it) {
          it = up.items.find(
            (x) =>
              x.tipe === "piutang" &&
              !x.dealId &&
              x.asalDealId === d.id &&
              x.termin === nama &&
              x.pihak === d.klien,
          );
          if (it) {
            it.dealId = d.id;
            delete it.asalDealId;
            ubah = true;
          }
        }
        const ket =
          (d.kode ? "[" + d.kode + "] " : "") + d.layanan + " — " + nama;
        if (!it) {
          if (up.abaikan.includes(d.id + ":" + nama)) return;
          it = {
            id: "tg-" + d.id + "-" + nama, // <-- UBAH (tadinya: uid())
            tipe: "piutang",
            pihak: d.klien,
            no:
              "WTX-" +
              parseTgl(d.tutup).getFullYear() +
              "-" +
              String(d.id).padStart(3, "0") +
              "-" +
              (nama === "DP" ? "DP" : "PL"),
            tgl: d.tutup,
            tempo: tempoTermin(d, nama),
            jumlah: jumlahTermin(d, i),
            ppn: 0,
            ket,
            oleh: FIN_ID,
            dealId: d.id,
            termin: nama,
            tempoOtomatis: true,
            bayar: [],
          };
          up.items.push(it);
          ubah = true;
        } else {
          const jml = Math.max(jumlahTermin(d, i), dibayar(it));
          if (it.pihak !== d.klien || it.jumlah !== jml || it.ket !== ket) {
            Object.assign(it, { pihak: d.klien, jumlah: jml, ket });
            ubah = true;
          }
          if (it.tempoOtomatis) {
            const tp = tempoTermin(d, nama);
            if (it.tempo !== tp) {
              it.tempo = tp;
              ubah = true;
            }
          }
        }
        // pembayaran simulasi: dicatat sekali, begitu tanggal rencananya tiba
        if (!it.simBayar) {
          const p = rencanaBayarTermin(d, nama, i);
          if (p && p.t <= hi) {
            const sisaIt = it.jumlah - dibayar(it);
            if (sisaIt > 0) {
              it.bayar.push({
                id: "by-" + d.id + "-" + nama, // <-- UBAH (tadinya: uid())
                tgl: p.t,
                jumlah: Math.min(p.jml, sisaIt),
                metode: p.metode,
                cat: p.cat,
                oleh: FIN_ID,
              });
              ubah = true;
            }
            it.simBayar = true;
          }
        }
      }),
    );
    return ubah;
  }

  // ====================================================================================================
  // 2. SEED: ANGGARAN (tiap divisi punya pengajuan tiap bulan; Creative selalu per proyek; Lead ikut mengajukan)
  // ====================================================================================================
  // Anggaran per divisi. [judul, kategori, jumlah min, jumlah maks]
  // Kantor, kendaraan, dan peralatan milik sendiri: tidak ada pos sewa kantor/alat. Listrik, air, internet = tagihan tetap (bukan anggaran).
  // Creative: nominal dihitung dari plafon proyek (tanpa min/maks) dan selalu terkait proyek klien.
  const POLA = {
    Creative: [
      ["Sewa area lokasi shooting (di luar)", "Sewa & Lisensi"],
      ["Transport & akomodasi shooting luar kota", "Perjalanan"],
      ["Perizinan lokasi & retribusi shooting luar", "Lainnya"],
      ["Konsumsi kru shooting", "Operasional"],
      [
        "Bahan habis pakai produksi (baterai, memory card, gaffer)",
        "Peralatan",
      ],
    ],
    "Business Development": [
      ["Entertain klien", "Marketing", 1500000, 3500000],
      ["Transport meeting klien luar kota", "Perjalanan", 800000, 2500000],
      ["Materi promosi & company profile cetak", "Marketing", 700000, 2000000],
    ],
    HR: [
      // ["Pelatihan karyawan (soft skill)", "Pelatihan", 2000000, 4500000],
      // ["Biaya rekrutmen", "Lainnya", 1500000, 3000000],
      ["Insentif khusus & tunjangan tambahan", "Penggajian", 2000000, 5000000],
      ["Gathering & apresiasi tim", "Operasional", 1500000, 3500000],
      ["Asuransi & medical check-up karyawan", "Lainnya", 1500000, 3500000],
    ],
    IT: [
      ["Lisensi software editing", "Sewa & Lisensi", 2000000, 4000000],
      ["Servis & perawatan komputer/perangkat", "Operasional", 700000, 1800000],
      ["Pemeliharaan jaringan & backup data", "Operasional", 500000, 1500000],
    ],
    Finance: [
      ["Software akuntansi", "Sewa & Lisensi", 800000, 2000000],
      ["Biaya administrasi & transaksi", "Operasional", 300000, 900000],
      ["Perawatan & perbaikan kecil kantor", "Operasional", 1000000, 3000000],
      ["ATK & perlengkapan kantor", "Operasional", 500000, 1500000],
      ["Kebersihan & pemeliharaan kantor", "Operasional", 600000, 1500000],
      ["Konsumsi & pantry kantor", "Operasional", 700000, 1800000],
    ],
  };
  // Pos Creative yang hanya muncul di bulan yang ada shooting di luar (dibiayai dari anggaran divisi Creative)
  const POLA_LUAR = [
    "Sewa area lokasi shooting (di luar)",
    "Transport & akomodasi shooting luar kota",
    "Perizinan lokasi & retribusi shooting luar",
  ];
  const ALASAN_TOLAK = [
    "Anggaran bulan ini terbatas, ajukan lagi bulan depan",
    "Gunakan sumber daya internal dulu",
    "Nominal terlalu besar, ajukan ulang dengan rincian",
    "Belum mendesak, tunda dulu",
  ];
  const adalahLead = (id) =>
    /^Lead/.test((EMP.find((e) => e.id === id) || {}).jabatan || "");
  const poolPengaju = (dv) => {
    const cari = (re) => EMP.filter((e) => re.test(e.jabatan)).map((e) => e.id);
    if (dv === "Creative")
      return [
        ...cari(/^Lead/),
        ...cari(/Creative Director|Production Manager/),
      ];
    if (dv === "Business Development") return cari(/Business/);
    if (dv === "HR") return cari(/HR/);
    if (dv === "IT") return cari(/\bIT\b/);
    if (dv === "Finance") return cari(/Finance/);
    return [];
  };

  function genAnggaran(ang, y, m, nBulan) {
    mulaiUid("ang" + y + "-" + m);
    // ...isi lama...
    const per = perKey(y, m),
      kini = adaBulan(y, m),
      akhir = kini ? TODAY.getDate() : hariDlm(y, m),
      r = rng(y * 997 + m * 131 + 29);
    const waktu = (d, jam = 9) =>
      iso(tglKey(new Date(y, m, Math.min(d, akhir))), jam);
    const tglHari = (d) => tglKey(new Date(y, m, Math.min(d, akhir)));
    // Penyetuju seed = kepala divisi (sama dengan aturan di anggaran.js), bukan Finance
    const KEPALA = {
      Creative: ["Creative Director"],
      "Business Development": ["Business Development Manager"],
      HR: ["Head of HR & IT Support"],
      IT: ["Head of HR & IT Support"],
      Finance: ["Head of Finance"],
    };
    const kepalaId = (dv) =>
      (
        EMP.find((e) => (KEPALA[dv] || []).includes(e.jabatan)) ||
        EMP.find((e) => e.jabatan === "CEO") ||
        EMP[0]
      ).id;
    const semuaKontrak = BDX ? BDX.kontrak() : [];
    const sisaDeal = (d) =>
      Math.round(d.nilai * PLAFON_BIAYA) -
      ang.items
        .filter((x) => x.dealId === d.id && x.status !== "ditolak")
        .reduce((a, x) => a + x.jumlah, 0);
    const totalPlafon = semuaKontrak.reduce(
      (a, d) => a + Math.round(d.nilai * PLAFON_BIAYA),
      0,
    );
    // nominal Creative dibagi rata ke seluruh bulan supaya plafon proyek tidak habis di bulan awal
    const jatahCreative = Math.min(
      1500000,
      Math.max(300000, totalPlafon / (nBulan * 3)),
    );
    // jadwal shooting Creative: bulan dengan shooting di luar Studio WTX = ada biaya sewa lokasi/transport
    const shoots = bacaShoot(),
      awalShoot = shoots.length
        ? shoots.map((s) => s.tgl.slice(0, 7)).sort()[0]
        : null,
      luarBulan = shoots.filter(
        (s) => s.tgl.slice(0, 7) === per && !/studio wtx/i.test(s.lokasi || ""),
      );

    DIVISI.forEach((dv) => {
      const pola = POLA[dv] || [],
        pool = poolPengaju(dv);
      if (!pola.length || !pool.length) return;
      const leads = pool.filter(adalahLead);
      const butuhLead = dv === "Creative" && !!leads.length;
      const butuh = dv === "Creative" ? 3 : 2;
      let butuhOk = true;
      // Creative: biaya sewa area & transport luar kota hanya di bulan yang ada shooting di luar.
      // Bulan yang sudah tercakup data jadwal shooting mengikuti jadwal; bulan sebelum data jadwal ada tetap acak.
      const acakLuar = r() < 0.55,
        luarPola =
          dv === "Creative" ? pola.filter((p) => POLA_LUAR.includes(p[0])) : [],
        biasaPola = pola.filter((p) => !luarPola.includes(p)),
        shootLuar =
          luarPola.length > 0 &&
          (awalShoot && per >= awalShoot ? luarBulan.length > 0 : acakLuar),
        daftarPola = shootLuar ? [...luarPola, ...biasaPola] : biasaPola;
      const mulai = shootLuar
          ? Math.floor(r() * luarPola.length)
          : Math.floor(r() * daftarPola.length),
        off = Math.floor(r() * pool.length);
      for (let k = 0; k < butuh; k++) {
        const [judul, kategori, lo, hi] =
          daftarPola[(mulai + k) % daftarPola.length];
        const hari = 1 + Math.floor(r() * 20);
        let jumlah,
          deal = null;
        if (dv === "Creative") {
          jumlah = Math.max(
            300000,
            lantai(jatahCreative * (0.6 + r() * 0.7), 50000),
          );
          const tAng = tglHari(hari);
          // hanya proyek yang sudah menang, DP-nya sudah masuk, dan belum selesai pada tanggal anggaran
          const layak = semuaKontrak.filter((d) => {
            const dp = rencanaBayarTermin(d, "DP", 0);
            return (
              dp &&
              dp.t <= tAng &&
              d.tutup <= tAng &&
              !(
                d.proyek === "selesai" &&
                d.tglSelesai &&
                d.tglSelesai < tAng
              ) &&
              sisaDeal(d) >= jumlah
            );
          });
          if (!layak.length) continue; // belum ada proyek yang boleh dianggarkan pada tanggal itu
          deal = layak[Math.floor(r() * layak.length)];
          jumlah = Math.min(jumlah, lantai(sisaDeal(deal), 50000));
          if (jumlah < 300000) continue;
        } else jumlah = lantai(lo + r() * (hi - lo), 50000);
        const oleh =
          butuhLead && k === 0
            ? leads[Math.floor(r() * leads.length)]
            : pool[(off + k) % pool.length];
        const p = r();
        const status = butuhOk
          ? "disetujui"
          : kini
            ? p < 0.35
              ? "disetujui"
              : p < 0.65
                ? "diajukan"
                : p < 0.85
                  ? "draft"
                  : "ditolak"
            : p < 0.8
              ? "disetujui"
              : "ditolak";
        if (status === "disetujui") butuhOk = false;
        const catatan = POLA_LUAR.includes(judul)
          ? luarBulan.length
            ? "Shooting di luar: " +
              luarBulan[0].judul +
              " (" +
              luarBulan[0].lokasi +
              "), biaya dari anggaran divisi Creative"
            : "Shooting di luar: biaya dari anggaran divisi Creative"
          : "";
        const it = {
          id: uid(),
          judul,
          divisi: dv,
          kategori,
          periode: per,
          jumlah,
          catatan,
          status,
          oleh,
          alasan: "",
          dealId: deal ? deal.id : null,
          klien: deal ? deal.klien : "",
          log: [{ t: waktu(hari), oleh, aksi: "Dibuat" }],
        };
        if (status !== "draft")
          it.log.push({ t: waktu(hari + 1), oleh, aksi: "Diajukan" });
        if (status === "disetujui" || status === "ditolak") {
          const pen = kepalaId(dv);
          if (status === "ditolak")
            it.alasan = ALASAN_TOLAK[Math.floor(r() * ALASAN_TOLAK.length)];
          it.log.push({
            t: waktu(hari + 2),
            oleh: pen,
            aksi:
              status === "disetujui" ? "Disetujui" : "Ditolak: " + it.alasan,
          });
        }
        ang.items.push(it);
        if (status === "disetujui") {
          const total = lantai(jumlah * (0.45 + r() * 0.5), 10000),
            bagian = r() < 0.5 ? 1 : 2,
            j1 = bagian === 1 ? total : lantai(total * 0.6, 10000);
          [j1, total - j1].slice(0, bagian).forEach((jml, b) => {
            if (jml > 0)
              ang.pakai.push({
                id: uid(),
                aid: it.id,
                tgl: tglHari(hari + 2 + b * 4),
                ket: ((b === 0 ? "Pembayaran " : "Pelunasan ") + judul).slice(
                  0,
                  80,
                ),
                jumlah: jml,
                oleh: kepalaId(dv),
              });
          });
        }
      }
    });
  }

  // ====================================================================================================
  // 3. SEED: KAS (hanya setoran modal awal; transaksi lain dicatat manual di halaman Kas)
  // ====================================================================================================
  function genKb(kb, y, m) {
    // ...isi lama (tidak perlu mulaiUid)...
    const hiTgl = hariIni();
    kb.seeded = kb.seeded || [];

    // setoran modal awal (Januari MIN_YEAR)
    if (y === MIN_YEAR && m === 0) {
      const tgl = tglKey(new Date(y, 0, 2));
      if (
        tgl <= hiTgl &&
        !kb.tx.some(
          (x) => x.jenis === "modal" && x.ket === "Setoran modal awal",
        )
      )
        kb.tx.push({
          id: "kas-modal-awal",
          oleh: FIN_ID,
          tgl,
          jenis: "modal",
          jumlah: MODAL_AWAL,
          ket: "Setoran modal awal",
        });
    }

    // Kas Kecil: isi tiap bulan dari Kas di Bank + pengeluaran kecil
    const tambah = (id, tx) => {
      if (kb.seeded.includes(id) || tx.tgl > hiTgl) return;
      kb.seeded.push(id);
      kb.tx.push({ id: "kas-" + id, oleh: FIN_ID, ...tx });
    };
    const key = perKey(y, m),
      r = rng(y * 991 + m * 53 + 777),
      isi = bulatK(1000000 + r() * 500000, 50000),
      POS = [
        ["Parkir & BBM kurir antar produk", 40000, 120000],
        ["Materai & fotokopi dokumen", 25000, 90000],
        ["Galon air & konsumsi kecil", 40000, 110000],
        ["Ongkir paket sampel klien", 30000, 150000],
        ["Perlengkapan kebersihan studio", 50000, 160000],
        ["Print & jilid proposal", 40000, 140000],
        ["Tinta spidol & ATK kecil", 20000, 80000],
      ];
    tambah("kk-" + key + "-isi", {
      tgl: tglKey(new Date(y, m, 3)),
      jenis: "kaskecil",
      jumlah: isi,
      ket: "Isi Kas Kecil " + BLN[m] + " " + y,
    });
    let sisa = Math.round(isi * 0.9);
    const n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const [ket, lo, hi] = pil(r, POS),
        jml = bulatK(lo + r() * (hi - lo), 5000),
        hari = 4 + Math.floor(r() * (hariDlm(y, m) - 3));
      if (jml > sisa) break;
      sisa -= jml;
      tambah("kk-" + key + "-" + i, {
        tgl: tglKey(new Date(y, m, hari)),
        jenis: "beban_kaskecil",
        jumlah: jml,
        ket,
      });
    }
  }

  // ====================================================================================================
  // 4. JURNAL
  // ====================================================================================================
  const B = (a, d, k) => ({ a, d: d || 0, k: k || 0 });
  const entri = (tgl, ref, sumber, kat, grup, ket, baris) => ({
    tgl,
    ref,
    sumber,
    kat,
    grup,
    ket,
    baris,
    jumlah: baris.reduce((a, b) => a + b.d, 0),
  });

  // Beban gaji bulan yang slipnya sudah dibayar DIBEKUKAN (snapshot) saat pertama kali dihitung setelah dibayar.
  // Koreksi absensi sesudahnya tidak lagi mengubah jurnal lama, jadi saldo kas tetap stabil.
  const ambilSnapGaji = () => {
    const s = store.get("gaji_snap", null);
    return s && s.ver === VERSI && s.d ? s : { ver: VERSI, d: {} };
  };
  let memoGaji = { hari: "", d: {} };
  function gajiBulan(y, m) {
    const k = y + "-" + m,
      snap = ambilSnapGaji();
    if (snap.d[k]) return snap.d[k];
    if (memoGaji.hari !== hariIni()) memoGaji = { hari: hariIni(), d: {} };
    if (!memoGaji.d[k]) {
      const g = { bruto: 0, beban: 0, bersih: 0, pph: 0 };
      EMP.forEach((e) => {
        const h = hitungSlip(e, m, y);
        g.bruto += h.bruto;
        g.beban += h.bruto - h.potTelat - h.potAlpa;
        g.bersih += h.bersih;
        g.pph += h.pph21;
      });
      memoGaji.d[k] = g;
    }
    const g = memoGaji.d[k];
    if (statusSlip(y, m).st === "dibayar") {
      snap.d[k] = g;
      store.set("gaji_snap", snap);
    }
    return g;
  }

  function susunDasar() {
    const up = ambil("utangpiutang"),
      ang = ambil("anggaran"),
      out = [];
    (up.items || []).forEach((it) => {
      const dok = it.no ? " · " + it.no : "",
        ppn = Math.min(Math.max(0, it.ppn || 0), it.jumlah);
      if (it.tipe === "piutang") {
        out.push(
          entri(
            it.tgl,
            "u:" + it.id,
            "Piutang",
            "Tagihan pelanggan",
            "operasi",
            "Invoice" + dok + " · " + it.pihak + (ppn ? " (termasuk PPN)" : ""),
            [
              B(A.piutang, it.jumlah, 0),
              B(A.pendapatan, 0, it.jumlah - ppn),
              B(A.ppnKeluaran, 0, ppn),
            ].filter((b) => b.d || b.k),
          ),
        );
        (it.bayar || []).forEach((p) =>
          out.push(
            entri(
              p.tgl,
              "ub:" + it.id + ":" + p.id,
              "Piutang",
              "Penerimaan dari pelanggan",
              "operasi",
              "Terima dari " + it.pihak + dok + (p.cat ? " · " + p.cat : ""),
              [B(A.kas, p.jumlah, 0), B(A.piutang, 0, p.jumlah)],
            ),
          ),
        );
      } else if (it.tipe === "utang") {
        out.push(
          entri(
            it.tgl,
            "u:" + it.id,
            "Utang",
            "Tagihan vendor",
            "operasi",
            "Tagihan " +
              it.pihak +
              dok +
              (it.proyekKlien ? " · proyek " + it.proyekKlien : "") +
              (ppn ? " (termasuk PPN)" : ""),
            [
              B(A.operasional, it.jumlah - ppn, 0),
              B(A.ppnMasukan, ppn, 0),
              B(A.utang, 0, it.jumlah),
            ].filter((b) => b.d || b.k),
          ),
        );
        (it.bayar || []).forEach((p) =>
          out.push(
            entri(
              p.tgl,
              "ub:" + it.id + ":" + p.id,
              "Utang",
              "Pembayaran ke vendor",
              "operasi",
              "Bayar utang " + it.pihak + dok + (p.cat ? " · " + p.cat : ""),
              [B(A.utang, p.jumlah, 0), B(A.kas, 0, p.jumlah)],
            ),
          ),
        );
      }
    });
    (ang.pakai || []).forEach((p) => {
      const a = (ang.items || []).find((x) => x.id === p.aid);
      if (!a) return;
      const akun = akunBeban(a.judul, a.kategori);
      out.push(
        entri(
          p.tgl,
          "a:" + p.id,
          "Anggaran",
          "Pemakaian anggaran",
          "operasi",
          p.ket + " · " + a.judul + " (" + a.divisi + ")",
          [B(akun, p.jumlah, 0), B(A.kas, 0, p.jumlah)],
        ),
      );
    });
    // Gaji: dicatat saat slip dibayar. PPh21 dipisah ke Beban Pajak Penghasilan.
    bulanSeed().forEach(([y, m]) => {
      const ss = statusSlip(y, m);
      if (ss.st !== "dibayar") return;
      const g = gajiBulan(y, m),
        pph = g.pph || 0;
      out.push(
        entri(
          tglKey(ss.tgl),
          "g:" + y + "-" + m,
          "Gaji",
          "Gaji & tunjangan",
          "operasi",
          "Gaji " + BLN[m] + " " + y + " (" + EMP.length + " pegawai)",
          [
            B(A.gaji, g.beban - pph, 0),
            B(A.pph21, pph, 0),
            B(A.kas, 0, g.beban),
          ].filter((b) => b.d || b.k),
        ),
      );
    });
    return out;
  }

  // Rekap PPN tiap akhir bulan: PPN Keluaran dan PPN Masukan ditutup ke Utang PPN.
  // Hanya terbentuk jika ada tagihan/invoice ber-PPN pada bulan itu.
  function susunPpn() {
    const up = ambil("utangpiutang"),
      per = {};
    (up.items || []).forEach((it) => {
      if (!(it.ppn > 0)) return;
      const k = it.tgl.slice(0, 7),
        x = (per[k] = per[k] || { o: 0, i: 0 });
      if (it.tipe === "piutang") x.o += it.ppn;
      else if (it.tipe === "utang") x.i += it.ppn;
    });
    const out = [];
    Object.keys(per)
      .sort()
      .forEach((k) => {
        const [y, m] = k.split("-").map(Number),
          akhir = tglKey(new Date(y, m, 0)); // hari terakhir bulan tsb
        if (akhir > hariIni()) return; // bulan berjalan belum direkap
        const { o, i } = per[k],
          net = o - i;
        out.push(
          entri(
            akhir,
            "ppn:" + k,
            "PPN",
            "Rekap PPN",
            "operasi",
            "Rekap PPN " + BLN[m - 1] + " " + y,
            [
              B(A.ppnKeluaran, o, 0),
              B(A.ppnMasukan, 0, i),
              net > 0 ? B(A.utangPpn, 0, net) : B(A.utangPpn, -net, 0),
            ].filter((b) => b.d || b.k),
          ),
        );
      });
    return out;
  }

  // Transaksi manual di halaman Kas -> [debit, kredit, kategori, grup]
  const KB_AKUN = {
    modal: [A.kas, A.modal, "Setoran modal", "pendanaan"],
    dividen: [A.dividen, A.kas, "Pembagian dividen", "pendanaan"],
    pendapatan: [A.kas, A.pendapatanLain, "Pendapatan lain-lain", "operasi"],
    beban: [A.operasional, A.kas, "Beban operasional", "operasi"],
    iklan: [A.iklan, A.kas, "Beban iklan", "operasi"],
    sewa: [A.sewa, A.kas, "Beban sewa", "operasi"],
    lisensi: [A.lisensi, A.kas, "Beban lisensi", "operasi"],
    asuransi: [A.asuransi, A.kas, "Beban asuransi", "operasi"],
    bank: [A.bank, A.kas, "Beban service bank", "operasi"],
    kaskecil: [A.kasKecil, A.kas, "Isi Kas Kecil", "operasi"],
    beban_kaskecil: [
      A.operasional,
      A.kasKecil,
      "Beban operasional (Kas Kecil)",
      "operasi",
    ],
    perlengkapan: [A.perlengkapan, A.kas, "Pembelian Perlengkapan", "operasi"],
    peralatan: [A.peralatan, A.kas, "Pembelian Peralatan", "investasi"],
    setor_ppn: [A.utangPpn, A.kas, "Setor PPN", "operasi"],
  };

  // Keterangan transaksi kas yang tersimpan dengan istilah Inggris (data lama) ditampilkan dalam bahasa Indonesia
  const ISTILAH_LAMA = [
    [/Petty Cash/g, "Kas Kecil"],
    [/Cash in Bank/g, "Kas di Bank"],
    [/Operating expense/gi, "Beban operasional"],
    [/Advertising expense/gi, "Beban iklan"],
    [/Rent expense/gi, "Beban sewa"],
    [/License expense/gi, "Beban lisensi"],
    [/Insurance expense/gi, "Beban asuransi"],
    [/Bank service charge/gi, "Beban service bank"],
    [/Beli Supplies/g, "Beli Perlengkapan"],
    [/Beli Equipment/g, "Beli Peralatan"],
  ];
  const ketIndo = (t) =>
    ISTILAH_LAMA.reduce(
      (x, [re, ganti]) => x.replace(re, ganti),
      String(t || ""),
    );

  function susunKb() {
    const kb = ambil("kasbank");
    return (kb.tx || [])
      .map((t) => {
        const c = KB_AKUN[t.jenis];
        if (!c) return null;
        return entri(
          t.tgl,
          "k:" + t.id,
          "Kas",
          c[2],
          c[3],
          ketIndo(t.ket) || c[2],
          [B(c[0], t.jumlah, 0), B(c[1], 0, t.jumlah)],
        );
      })
      .filter(Boolean);
  }

  // Penyusutan otomatis tiap akhir bulan (garis lurus) dari total pembelian Peralatan
  function susunPenyusutan() {
    const tx = (ambil("kasbank").tx || []).filter(
      (t) => t.jenis === "peralatan",
    );
    if (!tx.length) return [];
    const out = [];
    bulanSeed().forEach(([y, m]) => {
      const akhir = tglKey(new Date(y, m + 1, 0));
      if (akhir > hariIni()) return;
      const nilai = tx
        .filter((t) => t.tgl <= akhir)
        .reduce((a, t) => a + t.jumlah, 0);
      const dep = Math.round(nilai / MASA_PAKAI_BULAN);
      if (dep > 0)
        out.push(
          entri(
            akhir,
            "dep:" + y + "-" + m,
            "Penyusutan",
            "Penyusutan peralatan",
            "operasi",
            "Penyusutan Peralatan " + BLN[m] + " " + y,
            [B(A.penyusutan, dep, 0), B(A.akumPeralatan, 0, dep)],
          ),
        );
    });
    return out;
  }

  function jurnal() {
    const semua = [
      ...susunDasar(),
      ...susunPpn(),
      ...susunKb(),
      ...susunPenyusutan(),
    ].map((e, i) => ({ ...e, urut: i }));
    semua.sort((a, b) => a.tgl.localeCompare(b.tgl) || a.urut - b.urut);
    const cnt = {};
    semua.forEach((e) => {
      const k = e.tgl.slice(0, 7);
      cnt[k] = (cnt[k] || 0) + 1;
      e.no =
        "JU/" + k.replace("-", "/") + "/" + String(cnt[k]).padStart(3, "0");
    });
    return semua;
  }

  const grupBulan = (jur = jurnal()) => {
    const g = {};
    jur.forEach((e) =>
      (g[e.tgl.slice(0, 7)] = g[e.tgl.slice(0, 7)] || []).push(e),
    );
    return g;
  };

  // ====================================================================================================
  // 5. LAPORAN
  // ====================================================================================================
  const dalam = (e, dari, sampai) =>
    (!dari || e.tgl >= dari) && (!sampai || e.tgl <= sampai);

  function saldoAkun(jur, dari, sampai) {
    const mp = new Map();
    jur.forEach((e) => {
      if (!dalam(e, dari, sampai)) return;
      e.baris.forEach((b) => {
        const x = mp.get(b.a[0]) || { kode: b.a[0], nama: b.a[1], d: 0, k: 0 };
        x.d += b.d;
        x.k += b.k;
        mp.set(b.a[0], x);
      });
    });
    return mp;
  }

  function labaRugi(dari, sampai, jur = jurnal()) {
    const mp = saldoAkun(jur, dari, sampai),
      pend = [],
      beban = [];
    mp.forEach((v) => {
      const j = jenisAkun(v.kode);
      if (j === "pendapatan") pend.push([v.kode, v.nama, v.k - v.d]);
      if (j === "beban") beban.push([v.kode, v.nama, v.d - v.k]);
    });
    pend.sort((a, b) => a[0].localeCompare(b[0]));
    beban.sort((a, b) => a[0].localeCompare(b[0]));
    const sum = (a) => a.reduce((x, r) => x + r[2], 0),
      totalPend = sum(pend),
      totalBeban = sum(beban),
      produksi = sum(beban.filter((r) => r[0][0] === "5")),
      pajak = sum(beban.filter((r) => r[0] === A.pph21[0])), // Beban Pajak Penghasilan
      labaSebelumPajak = totalPend - (totalBeban - pajak);
    return {
      pend,
      beban,
      totalPend,
      totalBeban, // sudah termasuk beban pajak penghasilan
      produksi,
      labaKotor: totalPend - produksi,
      pajak,
      labaSebelumPajak, // pendapatan - semua beban selain pajak penghasilan
      laba: labaSebelumPajak - pajak, // laba bersih
    };
  }

  function neraca(sampai, jur = jurnal()) {
    const mp = saldoAkun(jur, null, sampai),
      sal = (a) => (mp.get(a[0]) ? mp.get(a[0]).d - mp.get(a[0]).k : 0),
      kre = (a) => -sal(a);
    const thn = sampai.slice(0, 4),
      awalTahun = thn + "-01-01";
    const lrAll = labaRugi(null, sampai, jur).laba,
      lrIni = labaRugi(awalTahun, sampai, jur).laba;
    // Dividen yang sudah diambil: sebelum tahun ini mengurangi laba ditahan, tahun ini tampil sendiri
    const divSemua = sal(A.dividen),
      mpIni = saldoAkun(jur, awalTahun, sampai).get(A.dividen[0]),
      divIni = mpIni ? mpIni.d - mpIni.k : 0,
      divLalu = divSemua - divIni;
    const aset = [
      [A.kas[1], sal(A.kas)],
      [A.kasKecil[1], sal(A.kasKecil)],
      [A.piutang[1], sal(A.piutang)],
      [A.perlengkapan[1], sal(A.perlengkapan)],
      [A.ppnMasukan[1], sal(A.ppnMasukan)],
      [A.peralatan[1], sal(A.peralatan)],
      [A.akumPeralatan[1], sal(A.akumPeralatan)], // negatif (pengurang aset)
    ];
    const liab = [
      [A.utang[1], kre(A.utang)],
      [A.ppnKeluaran[1], kre(A.ppnKeluaran)],
      [A.utangPpn[1], kre(A.utangPpn)],
    ];
    const ekuitas = [
      [A.modal[1], kre(A.modal)],
      ["Laba ditahan (tahun sebelumnya)", lrAll - lrIni - divLalu],
      ["Laba (rugi) tahun berjalan", lrIni],
      [A.dividen[1] + " (tahun berjalan)", -divIni], // pengurang ekuitas
    ];
    const sum = (a) => a.reduce((x, r) => x + r[1], 0);
    const totalAset = sum(aset),
      totalLiab = sum(liab),
      totalEkuitas = sum(ekuitas);
    return {
      aset,
      liab,
      ekuitas,
      totalAset,
      totalLiab,
      totalEkuitas,
      selisih: Math.round(totalAset - totalLiab - totalEkuitas),
    };
  }

  // Aturan dividen: pemilik mengambil dividen setiap tutup buku (per tahun), dari laba ditahan.
  // Syarat: (1) tahun buku yang sudah ditutup (tahun sebelum tanggal pengambilan) mencatat laba bersih positif,
  //         (2) jumlah tidak melebihi laba ditahan yang tersedia, dan
  //         (3) kas sesudah dividen masih menyisakan dana cadangan operasional (CADANGAN_BULAN x rata-rata beban bulanan tahun buku itu).
  function aturanDividen(tgl, jur = jurnal()) {
    const tahunBuku = +tgl.slice(0, 4) - 1,
      awal = tahunBuku + "-01-01",
      akhir = tahunBuku + "-12-31";
    const lr = labaRugi(awal, akhir, jur),
      labaBersih = lr.laba,
      labaDitahanSampai = labaRugi(null, akhir, jur).laba;
    // semua dividen yang sudah diambil sampai tanggal ini (tidak termasuk transaksi yang sedang dibuat)
    const div = saldoAkun(jur, null, tgl).get(A.dividen[0]),
      sudahDiambil = div ? div.d - div.k : 0;
    const labaDitahan = Math.max(0, labaDitahanSampai - sudahDiambil),
      cadangan = Math.round((lr.totalBeban / 12) * CADANGAN_BULAN),
      kas = saldoKas(tgl, jur, A.kas) + saldoKas(tgl, jur, A.kasKecil),
      maks = Math.max(0, Math.min(labaDitahan, kas - cadangan));
    let alasan = "";
    if (!(labaBersih > 0))
      alasan =
        "Tutup buku " +
        tahunBuku +
        " belum mencatat laba bersih yang aman, jadi dividen belum bisa diambil.";
    else if (!(labaDitahan > 0))
      alasan = "Laba ditahan sudah habis diambil sebagai dividen.";
    else if (!(maks > 0))
      alasan =
        "Kas belum cukup untuk menyisihkan dana cadangan operasional (" +
        CADANGAN_BULAN +
        " bulan beban).";
    return {
      tahunBuku,
      labaBersih,
      labaDitahan,
      sudahDiambil,
      cadangan,
      kas,
      maks: labaBersih > 0 ? maks : 0,
      boleh: !alasan,
      alasan,
    };
  }

  function arusKas(dari, sampai, jur = jurnal()) {
    let awal = 0;
    const op = new Map(),
      iv = new Map(),
      pd = new Map();
    jur.forEach((e) => {
      const net = e.baris.reduce(
        (a, b) => a + (b.a === A.kas ? b.d - b.k : 0),
        0,
      );
      if (!net) return;
      if (e.tgl < dari) awal += net;
      else if (e.tgl <= sampai) {
        const mp =
          e.grup === "pendanaan" ? pd : e.grup === "investasi" ? iv : op;
        mp.set(e.kat, (mp.get(e.kat) || 0) + net);
      }
    });
    const arr = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]);
    const operasi = arr(op),
      investasi = arr(iv),
      pendanaan = arr(pd),
      tO = operasi.reduce((a, r) => a + r[1], 0),
      tI = investasi.reduce((a, r) => a + r[1], 0),
      tP = pendanaan.reduce((a, r) => a + r[1], 0);
    return {
      saldoAwal: awal,
      operasi,
      investasi,
      pendanaan,
      totalOperasi: tO,
      totalInvestasi: tI,
      totalPendanaan: tP,
      kenaikan: tO + tI + tP,
      saldoAkhir: awal + tO + tI + tP,
    };
  }

  function bukuBesar(kode, dari, sampai, jur = jurnal()) {
    const akun = SEMUA_AKUN.find((a) => a[0] === kode) || [kode, kode],
      normal = sisiNormal(kode);
    const val = (b) => (normal === "d" ? b.d - b.k : b.k - b.d);
    let saldoAwal = 0;
    const rows = [];
    jur.forEach((e) =>
      e.baris.forEach((b) => {
        if (b.a[0] !== kode) return;
        if (dari && e.tgl < dari) saldoAwal += val(b);
        else if (!sampai || e.tgl <= sampai)
          rows.push({
            tgl: e.tgl,
            no: e.no,
            ket: e.ket,
            sumber: e.sumber,
            d: b.d,
            k: b.k,
            v: val(b),
          });
      }),
    );
    let s = saldoAwal;
    rows.forEach((r) => {
      s += r.v;
      r.saldo = s;
    });
    return {
      akun,
      normal,
      saldoAwal,
      rows,
      totalD: rows.reduce((a, r) => a + r.d, 0),
      totalK: rows.reduce((a, r) => a + r.k, 0),
      saldoAkhir: s,
    };
  }

  function neracaSaldo(sampai, jur = jurnal()) {
    const mp = saldoAkun(jur, null, sampai);
    return [...mp.values()]
      .sort((a, b) => a.kode.localeCompare(b.kode))
      .map((v) => ({
        ...v,
        normal: sisiNormal(v.kode),
        saldo: sisiNormal(v.kode) === "d" ? v.d - v.k : v.k - v.d,
      }));
  }

  // Mutasi akun Kas (satu-satunya akun kas)
  // Mutasi satu akun kas (bawaan: Kas di Bank; isi akun = A.kasKecil untuk Kas Kecil)
  function mutasiKas(dari, sampai, jur = jurnal(), akun = A.kas) {
    let awal = 0;
    const rows = [];
    jur.forEach((e) =>
      e.baris.forEach((b) => {
        if (b.a !== akun) return;
        if (dari && e.tgl < dari) awal += b.d - b.k;
        else if (!sampai || e.tgl <= sampai)
          rows.push({
            tgl: e.tgl,
            no: e.no,
            ref: e.ref,
            ket: e.ket,
            sumber: e.sumber,
            masuk: b.d,
            keluar: b.k,
          });
      }),
    );
    let s = awal;
    rows.forEach((r) => {
      s += r.masuk - r.keluar;
      r.saldo = s;
    });
    return {
      saldoAwal: awal,
      rows,
      masuk: rows.reduce((a, r) => a + r.masuk, 0),
      keluar: rows.reduce((a, r) => a + r.keluar, 0),
      saldoAkhir: s,
    };
  }
  const saldoKas = (sampai, jur = jurnal(), akun = A.kas) =>
    mutasiKas(null, sampai, jur, akun).saldoAkhir;

  // Estimasi beban gaji bulan berjalan yang belum dicatat (slip belum dibayar) pada rentang tanggal
  function gajiBelumDicatat(dari, sampai) {
    let t = 0;
    bulanSeed().forEach(([y, m]) => {
      const awal = tglKey(new Date(y, m, 1)),
        akhir = tglKey(new Date(y, m + 1, 0));
      if (akhir < dari || awal > sampai) return;
      if (statusSlip(y, m).st !== "dibayar") t += gajiBulan(y, m).beban;
    });
    return t;
  }

  // Unduh CSV (pemisah ";" dan BOM supaya terbuka benar di Excel Indonesia)
  function csv(nama, rows) {
    const q = (s) => '"' + String(s ?? "").replace(/"/g, '""') + '"';
    const isi = "\ufeff" + rows.map((r) => r.map(q).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([isi], { type: "text/csv;charset=utf-8" }),
    );
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Data anggaran lama: divisi Umum dilebur ke Finance, dan pos "dana cadangan gaji" dihapus (gaji sudah dijurnal dari slip)
  function rapikanAnggaran(ang) {
    const JUDUL_GAJI = "Dana cadangan gaji & tunjangan";
    ang.items.forEach((i) => {
      if (i.divisi === "Umum") i.divisi = "Finance";
    });
    ang.items = ang.items.filter((i) => i.judul !== JUDUL_GAJI);
    const ids = new Set(ang.items.map((i) => i.id));
    ang.pakai = ang.pakai.filter((p) => ids.has(p.aid));
  }

  // ====================================================================================================
  // 6. PASTIKAN DATA ADA
  // ====================================================================================================
  function pastikan() {
    const mon = bulanSeed();
    const tandai = (db, y, m) => db.simBulan.push(perKey(y, m));
    const belum = (db, y, m) => !db.simBulan.includes(perKey(y, m));

    let up = muat("utangpiutang", () => ({
      ver: VERSI,
      items: [],
      abaikan: [],
      simBulan: [],
    }));
    if (SEED_DEMO)
      mon.forEach(([y, m]) => {
        if (belum(up, y, m)) {
          genUP(up, y, m);
          tandai(up, y, m);
        }
      });
    cairkanTunda(up); // pembayaran terencana yang tanggalnya sudah tiba
    sinkronBD(up);
    store.set("utangpiutang", up);
    if (BDX && BDX.sinkronProyek) BDX.sinkronProyek(); // DP sudah masuk -> proyek BD naik ke "berjalan"

    let ang = muat("anggaran", () => ({
      ver: VERSI,
      items: [],
      pakai: [],
      simBulan: [],
    }));
    if (SEED_DEMO)
      mon.forEach(([y, m]) => {
        if (belum(ang, y, m)) {
          genAnggaran(ang, y, m, mon.length);
          tandai(ang, y, m);
        }
      });
    rapikanAnggaran(ang);
    store.set("anggaran", ang);
    store.set("anggaran", ang);
    try {
      localStorage.removeItem("hris_reimburse"); // sisa data sistem reimbursement yang sudah dihapus
    } catch (e) {}

    let kb = muat("kasbank", () => ({
      ver: VERSI,
      tx: [],
      cocok: {},
      opname: null,
    }));
    if (SEED_DEMO) mon.forEach(([y, m]) => genKb(kb, y, m));
    store.set("kasbank", kb);
  }

  window.KEU = {
    VERSI,
    A,
    DIVISI,
    akunBeban,
    MASA_PAKAI_BULAN,
    PPN_KODE,
    KB_AKUN,
    SEMUA_AKUN,
    jenisAkun,
    sisiNormal,
    pastikan,
    sinkronBD,
    cairkanTunda,
    jurnal,
    grupBulan,
    labaRugi,
    neraca,
    arusKas,
    bukuBesar,
    neracaSaldo,
    aturanDividen,
    CADANGAN_BULAN,
    mutasiKas,
    saldoKas,
    gajiBulan,
    gajiBelumDicatat,
    csv,
    bulanSeed,
    perKey,
    namaEmp,
    PENYETUJU,
  };
  pastikan();
})();
