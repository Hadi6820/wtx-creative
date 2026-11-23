// Mesin data keuangan HRIS WTX (dipakai bersama oleh semua halaman keuangan).
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, <script halaman>
// Memakai dari file lain: EMP, TODAY, BLN, MIN_YEAR, rng(), hitungSlip(), statusSlip() (payroll.js) · store, pad2(), tglKey(), parseTgl() (hris.js) · BD (bd-data.js, opsional)
//
// Isinya:
//   1. SEED  : data demo acak (rng tetap per bulan) dari Januari MIN_YEAR sampai bulan ini untuk Anggaran (per divisi), Utang & Piutang (invoice pelanggan + tagihan tetap),
//              Reimbursement, dan Kas & Bank. Tidak ada data statis; bulan yang sudah dibuat dicatat supaya tidak dobel.
//   2. JURNAL: semua transaksi diubah jadi jurnal berpasangan (debit = kredit) oleh KEU.jurnal().
//   3. LAPORAN: labaRugi, neraca, arusKas, bukuBesar, neracaSaldo, mutasiRek, saldoRek (semua dihitung dari jurnal yang sama, jadi selalu cocok).
// Kunci localStorage (lewat store): hris_anggaran, hris_utangpiutang, hris_reimburse, hris_kasbank.
// Jika VERSI dinaikkan, data lama dibuang dan dibuat ulang otomatis.
(() => {
  if (typeof store === "undefined" || typeof EMP === "undefined") return;

  // ---------- Pengaturan (ubah di sini) ----------
  const VERSI = 6; // dinaikkan: seed berubah (tagihan tetap, anggaran per divisi, aturan DP & pelunasan)
  const SEED_DEMO = true; // false = mulai kosong (tidak ada data acak)
  const MODAL_AWAL = 250000000; // setoran modal awal (Januari)
  const KAS_KECIL_AWAL = 10000000; // dana awal kas kecil (dipindah dari bank)
  const SKALA_HARGA = 2.2; // pengali nominal invoice acak (naikkan/turunkan untuk mengatur laba demo)
  const INVOICE_PER_BULAN = [3, 5]; // jumlah invoice pelanggan per bulan [min, maks]
  const MAKS_TELAT_DEMO = 30; // data demo: invoice pelanggan paling lama telat sekian hari (tidak ada tunggakan yang lebih tua dari ini)
  const PLAFON_BIAYA = 0.4; // sama dengan anggaran.js
  const PENYETUJU = ["CEO", "Head of Finance"];
  const DIVISI = [
    "Creative",
    "Business Development",
    "HR",
    "IT",
    "Finance",
    "Umum",
  ];
  const BDX = window.BD || null;
  const FIN_ID = (EMP.find((e) => /Finance/.test(e.jabatan)) || EMP[0]).id;

  // ---------- Bagan akun ----------
  const A = {
    kas: ["1-1100", "Kas & Bank"],
    piutang: ["1-1200", "Piutang Usaha"],
    utang: ["2-1100", "Utang Usaha"],
    utangRb: ["2-1200", "Utang Reimbursement"],
    utangPpn: ["2-1300", "Utang PPN"],
    utangPajak: ["2-1400", "Utang Pajak & BPJS"],
    modal: ["3-1100", "Modal Disetor"],
    pendapatan: ["4-1100", "Pendapatan Jasa"],
    bunga: ["4-2100", "Pendapatan Bunga"],
    produksi: ["5-1100", "Beban Produksi Proyek"],
    operasional: ["6-1100", "Beban Operasional"],
    gaji: ["6-3100", "Beban Gaji & Tunjangan"],
    adminBank: ["6-3200", "Beban Administrasi Bank"],
    kesehatan: ["6-2800", "Beban Kesehatan Pegawai"],
  };
  // Realisasi anggaran -> akun beban menurut kategori anggaran
  const BEBAN_KATEGORI = {
    Operasional: ["6-2100", "Beban Operasional Divisi"],
    Peralatan: ["6-2200", "Beban Peralatan"],
    "Sewa & Lisensi": ["6-2300", "Beban Sewa & Lisensi"],
    Perjalanan: ["6-2400", "Beban Perjalanan"],
    Marketing: ["6-2500", "Beban Marketing"],
    Pelatihan: ["6-2600", "Beban Pelatihan"],
    Penggajian: ["6-2700", "Beban Penggajian Tambahan"],
    Lainnya: ["6-2900", "Beban Lainnya"],
  };
  // Reimbursement -> akun beban menurut kategori klaim
  const KAT_RB = {
    "Transport & parkir": BEBAN_KATEGORI.Perjalanan,
    "Konsumsi & entertain": A.operasional,
    "Peralatan kecil": BEBAN_KATEGORI.Peralatan,
    Kesehatan: A.kesehatan,
    "Perjalanan dinas": BEBAN_KATEGORI.Perjalanan,
    Lainnya: BEBAN_KATEGORI.Lainnya,
  };
  const SEMUA_AKUN = (() => {
    const m = new Map();
    [
      ...Object.values(A),
      ...Object.values(BEBAN_KATEGORI),
      ...Object.values(KAT_RB),
    ].forEach((a) => m.set(a[0], a));
    return [...m.values()].sort((x, y) => x[0].localeCompare(y[0]));
  })();
  const jenisAkun = (kode) =>
    ({
      1: "aset",
      2: "liabilitas",
      3: "ekuitas",
      4: "pendapatan",
      5: "beban",
      6: "beban",
    })[kode[0]];
  const sisiNormal = (kode) => (/^[156]/.test(kode) ? "d" : "k");

  // ---------- Helper ----------
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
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
  // 1. SEED: UTANG & PIUTANG (invoice pelanggan + tagihan vendor)
  // ====================================================================================================
  const KLIEN = [
    "PT Maju Bersama",
    "Kopi Nusantara",
    "Dinas Pariwisata",
    "Café Senja",
    "Batik Lestari",
    "Hotel Danau Toba",
    "Klinik Sehat Prima",
    "Medan Fashion House",
    "Universitas Swasta Medan",
    "PT Sawit Makmur",
    "Toko Emas Kencana",
    "Resto Sumut Rasa",
  ];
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
  // Gaji karyawan, PPh 21 & BPJS dicatat dari payroll (lihat susunDasar), bukan dari daftar ini.
  // [pihak, keterangan, kode nomor, jumlah min, jumlah maks, tanggal terbit, jatuh tempo (hari setelah terbit)]
  const TAGIHAN_TETAP = [
    ["PLN (Listrik)", "Tagihan listrik kantor", "PLN", 3200000, 5800000, 3, 17],
    ["PDAM (Air)", "Tagihan air kantor", "PDAM", 350000, 750000, 4, 16],
    [
      "Penyedia Internet Kantor",
      "Tagihan internet/WiFi bulanan",
      "INET",
      1200000,
      1200000,
      5,
      10,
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
    const r = rng(y * 7919 + m * 104729 + 101),
      akhir = adaBulan(y, m) ? TODAY.getDate() : hariDlm(y, m),
      hi = hariIni(),
      batasBulan = tglKey(new Date(y, m + 1, 0));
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

    // --- invoice pelanggan (piutang) ---
    const nInv =
      INVOICE_PER_BULAN[0] +
      Math.floor(r() * (INVOICE_PER_BULAN[1] - INVOICE_PER_BULAN[0] + 1));
    for (let i = 0; i < nInv; i++) {
      const klien = pil(r, KLIEN),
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
      const subtotal = lines.reduce((a, l) => a + l.qty * l.harga, 0),
        ppn = r() < 0.5 ? Math.round(subtotal * 0.11) : 0,
        total = subtotal + ppn,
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
          ppn,
          ket: lay[0],
          oleh: FIN_ID,
          inv: { items: lines, subtotal, ppn, diskon: 0 },
          bayar: [],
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
        if (t > hi) return;
        const jml =
          cat === "Pelunasan" && terbayar > 0
            ? total - terbayar
            : porsi === 1
              ? total
              : Math.round((total * porsi) / 1000) * 1000;
        it.bayar.push(
          bayar(t, jml, cat, r() < 0.85 ? "Transfer bank" : "QRIS"),
        );
        terbayar += jml;
      });
      // invoice yang sudah lewat jatuh tempo lebih dari MAKS_TELAT_DEMO hari tidak dibiarkan menunggak: dilunasi di rentang itu
      if (terbayar < total && it.tempo < tambahHari(hi, -MAKS_TELAT_DEMO)) {
        const terakhir = it.bayar.reduce(
          (a, b) => (b.tgl > a ? b.tgl : a),
          tgl,
        );
        let t = tambahHari(it.tempo, off(5, MAKS_TELAT_DEMO));
        if (t < terakhir) t = terakhir;
        it.bayar.push(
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
    // Selalu dibayar sebelum jatuh tempo, jadi tidak ada tagihan tetap yang menunggak.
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
        };
      const tBayar = tambahHari(tgl, off(3, jtTetap - 2));
      if (tBayar <= hi)
        it.bayar.push(bayar(tBayar, jumlah, "Lunas", "Transfer bank"));
      up.items.push(it);
    });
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
        const ket = d.layanan + " — " + nama;
        if (!it) {
          if (up.abaikan.includes(d.id + ":" + nama)) return;
          it = {
            id: uid(),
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
            tempoOtomatis: true, // tempo mengikuti aturan BD (selesai + 15–30 hari) sampai diubah manual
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
                id: uid(),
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
      ["Honor fotografer/videografer freelance", "Penggajian"],
      ["Jasa editor freelance (kejar tayang)", "Penggajian"],
      [
        "Bahan habis pakai produksi (baterai, memory card, gaffer)",
        "Peralatan",
      ],
      ["Lisensi musik & stock footage", "Sewa & Lisensi"],
    ],
    "Business Development": [
      ["Entertain klien", "Marketing", 1500000, 3500000],
      ["Transport meeting klien luar kota", "Perjalanan", 800000, 2500000],
      ["Pelatihan negosiasi & sales", "Pelatihan", 1500000, 3000000],
      ["Materi promosi & company profile cetak", "Marketing", 700000, 2000000],
      [
        "Langganan tools CRM & database prospek",
        "Sewa & Lisensi",
        600000,
        1500000,
      ],
    ],
    HR: [
      ["Pelatihan karyawan (soft skill)", "Pelatihan", 2000000, 4500000],
      ["Biaya rekrutmen", "Lainnya", 1500000, 3000000],
      ["Insentif khusus & tunjangan tambahan", "Penggajian", 2000000, 5000000],
      ["Gathering & apresiasi tim", "Operasional", 1500000, 3500000],
      ["Asuransi & medical check-up karyawan", "Lainnya", 1500000, 3500000],
    ],
    IT: [
      ["Lisensi software editing", "Sewa & Lisensi", 2000000, 4000000],
      ["Hosting server & domain", "Sewa & Lisensi", 800000, 2000000],
      ["Pelatihan keamanan data", "Pelatihan", 1000000, 2500000],
      ["Servis & perawatan komputer/perangkat", "Operasional", 700000, 1800000],
      ["Pemeliharaan jaringan & backup data", "Operasional", 500000, 1500000],
    ],
    Finance: [
      ["Dana cadangan gaji & tunjangan", "Penggajian", 4000000, 8000000],
      ["Pelatihan perpajakan & akuntansi", "Pelatihan", 1500000, 3500000],
      ["Software akuntansi & e-faktur", "Sewa & Lisensi", 800000, 2000000],
      ["Jasa konsultan pajak & audit", "Lainnya", 2000000, 5000000],
      ["Biaya administrasi bank & transaksi", "Operasional", 300000, 900000],
    ],
    Umum: [
      ["Perawatan & perbaikan kecil kantor", "Operasional", 1000000, 3000000],
      [
        "Servis, pajak & BBM kendaraan operasional",
        "Operasional",
        1200000,
        3000000,
      ],
      ["ATK & perlengkapan kantor", "Operasional", 500000, 1500000],
      ["Kebersihan & pemeliharaan kantor", "Operasional", 600000, 1500000],
      ["Konsumsi & pantry kantor", "Operasional", 700000, 1800000],
      ["Kebutuhan umum lainnya", "Lainnya", 500000, 1500000],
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
    return [...cari(/Finance/), ...cari(/HR Admin/)]; // Umum
  };

  function genAnggaran(ang, y, m, nBulan) {
    const per = perKey(y, m),
      kini = adaBulan(y, m),
      akhir = kini ? TODAY.getDate() : hariDlm(y, m),
      r = rng(y * 997 + m * 131 + 29),
      batas = tglKey(new Date(y, m + 1, 0));
    const waktu = (d, jam = 9) =>
      iso(tglKey(new Date(y, m, Math.min(d, akhir))), jam);
    const tglHari = (d) => tglKey(new Date(y, m, Math.min(d, akhir)));
    const penyetuju = EMP.filter((e) => PENYETUJU.includes(e.jabatan)).map(
      (e) => e.id,
    );
    const semuaKontrak = BDX ? BDX.kontrak() : [];
    const sampai = semuaKontrak.filter((d) => !d.tutup || d.tutup <= batas);
    const kontrakBulan = sampai.length ? sampai : semuaKontrak;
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
    const jatahCreative = Math.max(300000, totalPlafon / (nBulan * 3));

    DIVISI.forEach((dv) => {
      const pola = POLA[dv] || [],
        pool = poolPengaju(dv);
      if (!pola.length || !pool.length) return;
      const leads = pool.filter(adalahLead);
      const butuhLead = dv === "Creative" && !!leads.length;
      const butuh = dv === "Creative" ? 3 : 2;
      let butuhOk = true;
      // Creative: biaya sewa area & transport luar kota hanya di bulan yang ada shooting di luar
      const luarPola =
          dv === "Creative" ? pola.filter((p) => POLA_LUAR.includes(p[0])) : [],
        biasaPola = pola.filter((p) => !luarPola.includes(p)),
        shootLuar = luarPola.length > 0 && r() < 0.55,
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
        // proyek baru hanya dianggarkan setelah DP min 50% masuk (tanggal DP mengikuti rencanaBayarTermin)
        const dpMasuk = (d) =>
          rencanaBayarTermin(d, "DP", 0).t <= tglHari(hari);
        if (dv === "Creative") {
          jumlah = Math.max(
            300000,
            lantai(jatahCreative * (0.6 + r() * 0.7), 50000),
          );
          let layak = kontrakBulan.filter(
            (d) => dpMasuk(d) && sisaDeal(d) >= jumlah,
          );
          if (!layak.length)
            // bulan sebelum proyek ada di pipeline: pakai proyek yang DP-nya sudah masuk per hari ini
            layak = semuaKontrak.filter(
              (d) =>
                rencanaBayarTermin(d, "DP", 0).t <= hariIni() &&
                sisaDeal(d) >= 300000,
            );
          if (!layak.length) continue; // semua plafon proyek habis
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
        const it = {
          id: uid(),
          judul,
          divisi: dv,
          kategori,
          periode: per,
          jumlah,
          catatan: POLA_LUAR.includes(judul)
            ? "Shooting di luar: biaya dari anggaran divisi Creative"
            : "",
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
          const ap = penyetuju.filter((id) => id !== oleh),
            pen = ap.length ? ap[Math.floor(r() * ap.length)] : penyetuju[0];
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
                oleh,
              });
          });
        }
      }
    });
  }

  // ====================================================================================================
  // 3. SEED: REIMBURSEMENT
  // ====================================================================================================
  // [kategori, keterangan, jumlah min, jumlah maks]
  const POLA_RB = [
    ["Transport & parkir", "Grab ke lokasi shooting", 80000, 300000],
    ["Transport & parkir", "Parkir & tol lokasi klien", 40000, 200000],
    ["Transport & parkir", "Bensin mobil operasional", 150000, 400000],
    ["Konsumsi & entertain", "Makan siang kru shooting", 150000, 600000],
    ["Konsumsi & entertain", "Snack & kopi meeting klien", 100000, 400000],
    ["Peralatan kecil", "Baterai & memory card", 120000, 700000],
    ["Peralatan kecil", "Kabel, konektor, gaffer tape", 80000, 500000],
    ["Kesehatan", "Obat & vitamin", 80000, 350000],
    ["Perjalanan dinas", "Tiket & penginapan luar kota", 600000, 2500000],
    ["Lainnya", "Cetak dokumen & fotokopi", 50000, 250000],
    ["Lainnya", "Pengiriman paket ke klien", 60000, 300000],
  ];
  function genRb(rb, y, m) {
    const r = rng(y * 613 + m * 8191 + 59),
      akhir = adaBulan(y, m) ? TODAY.getDate() : hariDlm(y, m),
      hi = hariIni(),
      penyetuju = EMP.filter((e) => PENYETUJU.includes(e.jabatan)).map(
        (e) => e.id,
      );
    const tg = (d) => tglKey(new Date(y, m, Math.min(Math.max(d, 1), akhir)));
    const n = 6 + Math.floor(r() * 5);
    const prefixNo = "RMB/" + y + "/" + pad2(m + 1) + "/";
    const sudahAda = rb.items.filter((c) => c.no.startsWith(prefixNo)).length;
    for (let i = 0; i < n; i++) {
      const [kat, ket, lo, hiA] = pil(r, POLA_RB),
        peg = pil(r, EMP),
        jumlah = bulatK(lo + r() * (hiA - lo), 5000),
        tgl = tg(1 + Math.floor(r() * 26));
      const c = {
        id: uid(),
        no: prefixNo + String(sudahAda + i + 1).padStart(3, "0"),
        oleh: peg.id,
        tgl,
        kategori: kat,
        ket,
        jumlah,
        bukti: "Nota " + (1000 + Math.floor(r() * 9000)),
        status: "diajukan",
        alasan: "",
        log: [{ t: iso(tgl, 10), oleh: peg.id, aksi: "Diajukan" }],
      };
      const ap = penyetuju.filter((id) => id !== peg.id),
        pen = ap.length ? pil(r, ap) : penyetuju[0],
        x = r(),
        tSetuju = tambahHari(tgl, 1 + Math.floor(r() * 3)),
        tBayar = tambahHari(tSetuju, 1 + Math.floor(r() * 4));
      if (tSetuju <= hi) {
        if (x < 0.1) {
          c.status = "ditolak";
          c.alasan = pil(r, [
            "Bukti tidak lengkap",
            "Tidak sesuai kebijakan biaya",
            "Sudah ditanggung klien",
          ]);
          c.log.push({
            t: iso(tSetuju, 11),
            oleh: pen,
            aksi: "Ditolak: " + c.alasan,
          });
        } else {
          c.status = "disetujui";
          c.tglSetuju = tSetuju;
          c.penyetuju = pen;
          c.log.push({ t: iso(tSetuju, 11), oleh: pen, aksi: "Disetujui" });
          if (tBayar <= hi) {
            const bayar = pil(r, [4, 15]);
            c.status = "dibayar";
            c.tglBayar = tBayar;
            c.pembayar = bayar;
            c.metode =
              jumlah <= 300000 && r() < 0.5 ? "Tunai" : "Transfer bank";
            c.log.push({
              t: iso(tBayar, 14),
              oleh: bayar,
              aksi: "Dibayar (" + c.metode + ")",
            });
          }
        }
      }
      rb.items.push(c);
    }
  }

  // ====================================================================================================
  // 4. SEED: KAS & BANK (modal awal, kas kecil, biaya admin, bunga, isi ulang kas kecil)
  // ====================================================================================================
  const REK_DEFAULT = () => [
    { id: "bank", nama: "Bank Utama", tipe: "bank" },
    { id: "kas", nama: "Kas Kecil", tipe: "kas" },
  ];
  function genKb(kb, y, m, dasar) {
    const r = rng(y * 31 + m * 977 + 7),
      akhir = hariDlm(y, m),
      per = perKey(y, m),
      hi = hariIni(),
      kini = adaBulan(y, m);
    const tg = (d) => tglKey(new Date(y, m, d));
    const tambah = (o) => {
      if (o.tgl > hi) return;
      if (
        kb.tx.some(
          (x) => x.tgl === o.tgl && x.jenis === o.jenis && x.ket === o.ket,
        )
      )
        return;
      kb.tx.push({ id: uid(), oleh: FIN_ID, ...o });
    };
    if (y === MIN_YEAR && m === 0) {
      tambah({
        tgl: tg(2),
        jenis: "modal",
        rek: "bank",
        jumlah: MODAL_AWAL,
        ket: "Setoran modal awal",
      });
      tambah({
        tgl: tg(5),
        jenis: "transfer",
        rek: "bank",
        ke: "kas",
        jumlah: KAS_KECIL_AWAL,
        ket: "Dana awal kas kecil",
      });
    }
    tambah({
      tgl: tg(Math.min(25, akhir)),
      jenis: "admin",
      rek: "bank",
      jumlah: 15000,
      ket: "Biaya administrasi bank bulanan",
    });
    tambah({
      tgl: tg(akhir),
      jenis: "bunga",
      rek: "bank",
      jumlah: bulatK(20000 + r() * 70000, 100),
      ket: "Bunga jasa giro",
    });
    if (!kini) {
      // isi ulang kas kecil (sistem imprest): sebesar kas kecil yang terpakai bulan itu
      let masuk = 0,
        keluar = 0;
      dasar.forEach((e) => {
        if (e.tgl.slice(0, 7) !== per) return;
        e.baris.forEach((b) => {
          if (b.a === A.kas && b.rek === "kas") {
            masuk += b.d;
            keluar += b.k;
          }
        });
      });
      const isi = Math.ceil((keluar - masuk) / 100000) * 100000;
      if (isi > 0)
        tambah({
          tgl: tg(akhir),
          jenis: "transfer",
          rek: "bank",
          ke: "kas",
          jumlah: isi,
          ket: "Isi ulang kas kecil",
        });
    }
  }

  // ====================================================================================================
  // 5. JURNAL
  // ====================================================================================================
  const B = (a, d, k, rek) => ({ a, d: d || 0, k: k || 0, rek });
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

  let memoGaji = { hari: "", d: {} };
  function gajiBulan(y, m) {
    if (memoGaji.hari !== hariIni()) memoGaji = { hari: hariIni(), d: {} };
    const k = y + "-" + m;
    if (!memoGaji.d[k]) {
      const g = { bruto: 0, beban: 0, bersih: 0, hutang: 0 };
      EMP.forEach((e) => {
        const h = hitungSlip(e, m, y);
        g.bruto += h.bruto;
        g.beban += h.bruto - h.potTelat - h.potAlpa;
        g.bersih += h.bersih;
        g.hutang += h.pph21 + h.bpjskes + h.bpjstk;
      });
      memoGaji.d[k] = g;
    }
    return memoGaji.d[k];
  }

  function susunDasar() {
    const up = ambil("utangpiutang"),
      ang = ambil("anggaran"),
      rb = ambil("reimburse"),
      hi = hariIni(),
      out = [];
    const metodeRek = (m) => (m === "Tunai" ? "kas" : "bank");
    const ppnBulan = {};
    (up.items || []).forEach((it) => {
      const dok = it.no ? " · " + it.no : "";
      if (it.tipe === "piutang") {
        const ppn = it.ppn || (it.inv && it.inv.ppn) || 0;
        const b = [
          B(A.piutang, it.jumlah, 0),
          B(A.pendapatan, 0, it.jumlah - ppn),
        ];
        if (ppn > 0) {
          b.push(B(A.utangPpn, 0, ppn));
          ppnBulan[it.tgl.slice(0, 7)] =
            (ppnBulan[it.tgl.slice(0, 7)] || 0) + ppn;
        }
        out.push(
          entri(
            it.tgl,
            "u:" + it.id,
            "Piutang",
            "Tagihan pelanggan",
            "operasi",
            "Invoice" + dok + " · " + it.pihak,
            b,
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
              [
                B(A.kas, p.jumlah, 0, metodeRek(p.metode)),
                B(A.piutang, 0, p.jumlah),
              ],
            ),
          ),
        );
      } else if (it.tipe === "utang") {
        const beban =
          it.proyekId || it.proyekKlien ? A.produksi : A.operasional;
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
              (it.proyekKlien ? " · proyek " + it.proyekKlien : ""),
            [B(beban, it.jumlah, 0), B(A.utang, 0, it.jumlah)],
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
              [
                B(A.utang, p.jumlah, 0),
                B(A.kas, 0, p.jumlah, metodeRek(p.metode)),
              ],
            ),
          ),
        );
      }
    });
    (ang.pakai || []).forEach((p) => {
      const a = (ang.items || []).find((x) => x.id === p.aid);
      if (!a) return;
      const akun = BEBAN_KATEGORI[a.kategori] || BEBAN_KATEGORI.Lainnya,
        rek =
          a.kategori === "Operasional" && p.jumlah <= 1500000 ? "kas" : "bank";
      out.push(
        entri(
          p.tgl,
          "a:" + p.id,
          "Anggaran",
          "Pemakaian anggaran",
          "operasi",
          p.ket + " · " + a.judul + " (" + a.divisi + ")",
          [B(akun, p.jumlah, 0), B(A.kas, 0, p.jumlah, rek)],
        ),
      );
    });
    (rb.items || []).forEach((c) => {
      const akun = KAT_RB[c.kategori] || BEBAN_KATEGORI.Lainnya,
        ket = c.no + " · " + namaEmp(c.oleh) + " · " + c.ket;
      if (c.tglSetuju && (c.status === "disetujui" || c.status === "dibayar"))
        out.push(
          entri(
            c.tglSetuju,
            "r:" + c.id + ":s",
            "Reimbursement",
            "Klaim disetujui",
            "operasi",
            "Klaim " + ket,
            [B(akun, c.jumlah, 0), B(A.utangRb, 0, c.jumlah)],
          ),
        );
      if (c.status === "dibayar" && c.tglBayar)
        out.push(
          entri(
            c.tglBayar,
            "r:" + c.id + ":b",
            "Reimbursement",
            "Reimbursement pegawai",
            "operasi",
            "Bayar klaim " + ket,
            [
              B(A.utangRb, c.jumlah, 0),
              B(A.kas, 0, c.jumlah, metodeRek(c.metode)),
            ],
          ),
        );
    });
    // gaji (payroll): dicatat saat slip dibayar; PPh 21 & BPJS disetor tanggal 10 bulan berikutnya
    bulanSeed().forEach(([y, m]) => {
      const ss = statusSlip(y, m);
      if (ss.st !== "dibayar") return;
      const g = gajiBulan(y, m);
      out.push(
        entri(
          tglKey(ss.tgl),
          "g:" + y + "-" + m,
          "Gaji",
          "Gaji & tunjangan",
          "operasi",
          "Gaji " + BLN[m] + " " + y + " (" + EMP.length + " pegawai)",
          [
            B(A.gaji, g.beban, 0),
            B(A.kas, 0, g.bersih, "bank"),
            B(A.utangPajak, 0, g.hutang),
          ],
        ),
      );
      const tS = tglKey(new Date(y, m + 1, 10));
      if (tS <= hi && g.hutang > 0)
        out.push(
          entri(
            tS,
            "gs:" + y + "-" + m,
            "Pajak & BPJS",
            "Setoran pajak & BPJS",
            "operasi",
            "Setor PPh 21 & BPJS " + BLN[m] + " " + y,
            [B(A.utangPajak, g.hutang, 0), B(A.kas, 0, g.hutang, "bank")],
          ),
        );
    });
    // PPN keluaran: disetor tanggal 15 bulan berikutnya
    Object.keys(ppnBulan).forEach((k) => {
      const [y, m] = k.split("-").map(Number),
        tS = tglKey(new Date(y, m, 15)); // m sudah 1-based => bulan berikutnya
      if (tS <= hi)
        out.push(
          entri(
            tS,
            "ppn:" + k,
            "PPN",
            "Setoran PPN",
            "operasi",
            "Setor PPN masa " + BLN[m - 1] + " " + y,
            [B(A.utangPpn, ppnBulan[k], 0), B(A.kas, 0, ppnBulan[k], "bank")],
          ),
        );
    });
    return out;
  }

  function susunKb() {
    const kb = ambil("kasbank");
    return (kb.tx || []).map((t) => {
      const k = "k:" + t.id;
      if (t.jenis === "modal")
        return entri(
          t.tgl,
          k,
          "Kas & Bank",
          "Setoran modal",
          "pendanaan",
          t.ket || "Setoran modal",
          [B(A.kas, t.jumlah, 0, t.rek), B(A.modal, 0, t.jumlah)],
        );
      if (t.jenis === "admin")
        return entri(
          t.tgl,
          k,
          "Kas & Bank",
          "Biaya administrasi bank",
          "operasi",
          t.ket || "Biaya administrasi bank",
          [B(A.adminBank, t.jumlah, 0), B(A.kas, 0, t.jumlah, t.rek)],
        );
      if (t.jenis === "bunga")
        return entri(
          t.tgl,
          k,
          "Kas & Bank",
          "Pendapatan bunga",
          "operasi",
          t.ket || "Bunga jasa giro",
          [B(A.kas, t.jumlah, 0, t.rek), B(A.bunga, 0, t.jumlah)],
        );
      return entri(
        t.tgl,
        k,
        "Kas & Bank",
        "Transfer antar rekening",
        "transfer",
        t.ket || "Transfer antar rekening",
        [B(A.kas, t.jumlah, 0, t.ke), B(A.kas, 0, t.jumlah, t.rek)],
      );
    });
  }

  // Semua jurnal, urut tanggal, bernomor JU/YYYY/MM/NNN per bulan
  function jurnal() {
    const semua = [...susunDasar(), ...susunKb()].map((e, i) => ({
      ...e,
      urut: i,
    }));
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
  // 6. LAPORAN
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
      produksi = sum(beban.filter((r) => r[0][0] === "5"));
    return {
      pend,
      beban,
      totalPend,
      totalBeban,
      produksi,
      labaKotor: totalPend - produksi,
      laba: totalPend - totalBeban,
    };
  }

  function neraca(sampai, jur = jurnal()) {
    const mp = saldoAkun(jur, null, sampai),
      sal = (a) => (mp.get(a[0]) ? mp.get(a[0]).d - mp.get(a[0]).k : 0),
      kre = (a) => -sal(a);
    const rek = { bank: 0, kas: 0 };
    jur.forEach((e) => {
      if (e.tgl > sampai) return;
      e.baris.forEach((b) => {
        if (b.a === A.kas)
          rek[b.rek || "bank"] = (rek[b.rek || "bank"] || 0) + b.d - b.k;
      });
    });
    const thn = sampai.slice(0, 4),
      awalTahun = thn + "-01-01";
    const lrAll = labaRugi(null, sampai, jur).laba,
      lrIni = labaRugi(awalTahun, sampai, jur).laba;
    const aset = [
      ["Bank Utama", rek.bank],
      ["Kas Kecil", rek.kas],
      [A.piutang[1], sal(A.piutang)],
    ];
    const liab = [A.utang, A.utangRb, A.utangPpn, A.utangPajak].map((a) => [
      a[1],
      kre(a),
    ]);
    const ekuitas = [
      [A.modal[1], kre(A.modal)],
      ["Laba ditahan (tahun sebelumnya)", lrAll - lrIni],
      ["Laba (rugi) tahun berjalan", lrIni],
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

  function arusKas(dari, sampai, jur = jurnal()) {
    let awal = 0;
    const op = new Map(),
      pd = new Map();
    jur.forEach((e) => {
      const net = e.baris.reduce(
        (a, b) => a + (b.a === A.kas ? b.d - b.k : 0),
        0,
      );
      if (e.grup === "transfer" || !net) return;
      if (e.tgl < dari) awal += net;
      else if (e.tgl <= sampai) {
        const mp = e.grup === "pendanaan" ? pd : op;
        mp.set(e.kat, (mp.get(e.kat) || 0) + net);
      }
    });
    const arr = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]);
    const operasi = arr(op),
      pendanaan = arr(pd),
      tO = operasi.reduce((a, r) => a + r[1], 0),
      tP = pendanaan.reduce((a, r) => a + r[1], 0);
    return {
      saldoAwal: awal,
      operasi,
      pendanaan,
      totalOperasi: tO,
      totalPendanaan: tP,
      kenaikan: tO + tP,
      saldoAkhir: awal + tO + tP,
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

  // Mutasi satu rekening kas/bank
  function mutasiRek(rek, dari, sampai, jur = jurnal()) {
    let awal = 0;
    const rows = [];
    jur.forEach((e) =>
      e.baris.forEach((b) => {
        if (b.a !== A.kas || (b.rek || "bank") !== rek) return;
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
  const saldoRek = (rek, sampai, jur = jurnal()) =>
    mutasiRek(rek, null, sampai, jur).saldoAkhir;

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

  // ====================================================================================================
  // 7. PASTIKAN DATA ADA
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
    store.set("anggaran", ang);

    let rb = muat("reimburse", () => ({ ver: VERSI, items: [], simBulan: [] }));
    if (SEED_DEMO)
      mon.forEach(([y, m]) => {
        if (belum(rb, y, m)) {
          genRb(rb, y, m);
          tandai(rb, y, m);
        }
      });
    store.set("reimburse", rb);

    let kb = muat("kasbank", () => ({
      ver: VERSI,
      rek: REK_DEFAULT(),
      tx: [],
      cocok: {},
      koran: {},
    }));
    if (SEED_DEMO) {
      const dasar = susunDasar();
      mon.forEach(([y, m]) => genKb(kb, y, m, dasar));
    }
    store.set("kasbank", kb);
  }

  window.KEU = {
    VERSI,
    A,
    DIVISI,
    BEBAN_KATEGORI,
    KAT_RB,
    SEMUA_AKUN,
    jenisAkun,
    sisiNormal,
    pastikan,
    sinkronBD,
    jurnal,
    grupBulan,
    labaRugi,
    neraca,
    arusKas,
    bukuBesar,
    neracaSaldo,
    mutasiRek,
    saldoRek,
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
