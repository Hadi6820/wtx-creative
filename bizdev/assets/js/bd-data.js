// =============================================================================
// bd-data.js — Lapisan data Business Development (BD)
// =============================================================================
// Dipakai portal BD (dashboard, pipeline, klien, meeting) DAN halaman HRIS Finance
// (anggaran.js, utang-piutang.js), supaya data klien yang berjalan satu sumber dengan pipeline.
//
// Urutan script : payroll.js, sidebar.js, hris.js, bd-data.js, (app.js / script halaman)
// Memakai dari payroll.js/hris.js : EMP, TODAY, HARI, BLN, tglKey, parseTgl, rng
// Variabel global yang dibuat     : BD (satu saja, supaya tidak bentrok dengan script HRIS lain)
//
// ATURAN PEMBAYARAN KONTRAK (deal "menang")
//   1. DP minimal 50% dari nilai kontrak. Selama DP belum masuk, proyek berstatus "menunggu_dp"
//      dan TIDAK boleh berjalan / ditandai selesai. DP dihitung dari pembayaran piutang di
//      HRIS Finance (hris_utangpiutang) yang punya dealId yang sama dengan deal.
//   2. Sisa pelunasan wajib terbayar paling lambat 15–30 hari setelah proyek selesai
//      (deal.tempoHari, dibatasi 15–30, default 30). Jatuh tempo = tglSelesai + tempoHari.
//
// SIKLUS PROYEK (deal.proyek)  menunggu_dp  ->  berjalan  ->  selesai
//   - menunggu_dp -> berjalan : otomatis oleh BD.sinkronProyek() begitu DP >= 50% tercatat.
//   - berjalan -> selesai     : lewat BD.tandaiSelesai(id) (menolak kalau DP belum 50%).
//
// Percobaan cepat data demo mingguan: di console jalankan localStorage.bd_minggu = (angka - 2), lalu muat ulang.
// =============================================================================
(function () {
  // ---------- Pengaturan ----------
  const VERSI_SEED = 6;
  // true = data demo ikut "bergerak" tiap minggu (lead baru, deal maju, menang/kalah, proyek selesai, meeting baru).
  // Hasilnya deterministik per nomor minggu, dan minggu yang terlewat dikejar otomatis saat halaman dibuka.
  const SEED_MINGGUAN = true;
  const MAKS_KEJAR = 12; // paling banyak mengejar 12 minggu terlewat

  // Aturan pembayaran kontrak
  const DP_MIN = 0.5; // DP minimal 50% dari nilai kontrak
  const DP_TEMPO_HARI = 7; // batas bayar DP sejak deal menang (dipakai untuk tanda "DP telat" & jatuh tempo invoice DP)
  const TEMPO_MIN = 15; // pelunasan: paling cepat jatuh tempo 15 hari setelah proyek selesai
  const TEMPO_MAX = 30; // pelunasan: paling lambat 30 hari setelah proyek selesai
  const TEMPO_DEFAULT = 30;
  const SEGERA_HARI = 5; // peringatan "segera jatuh tempo" untuk pelunasan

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

  // Pembaca data modul lain (hanya baca)
  const bacaDB = (kunci) => {
    try {
      return JSON.parse(localStorage.getItem(kunci));
    } catch (e) {
      return null;
    }
  };

  // ---------- Helper umum ----------
  const sama = (a, b) =>
    String(a || "")
      .trim()
      .toLowerCase() ===
    String(b || "")
      .trim()
      .toLowerCase();
  const rp = (n) => "Rp " + Math.round(n || 0).toLocaleString("id-ID");
  const pilih = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const bulatkan = (n, k = 500000) => Math.round(n / k) * k;
  const hashNama = (s) =>
    [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);

  // Pembangkit acak deterministik: pakai rng dari payroll.js/hris.js; kalau tidak ada, pakai cadangan.
  const buatRng =
    typeof rng === "function"
      ? rng
      : function (seed) {
          let a = seed >>> 0;
          return function () {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
          };
        };

  // ---------- Helper tanggal ----------
  const tambah = (s, n) => {
    const d = parseTgl(s);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  const plus = (n) => {
    const d = new Date(TODAY);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  const selisih = (s) => Math.round((parseTgl(s) - TODAY) / 864e5); // hari dari hari ini (negatif = sudah lewat)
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
  const hariKerja = (s) => {
    const d = parseTgl(s);
    if (d.getDay() === 6) return tambah(s, 2);
    if (d.getDay() === 0) return tambah(s, 1);
    return s;
  };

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
  // ID deal tidak pernah dipakai ulang (counter terpisah), supaya kode proyek, termin Finance, dan proyek Creative tidak tertukar
  const nextDealId = () => {
    const maks = pipeline().reduce((m, x) => Math.max(m, x.id), 0);
    const n = Math.max(bstore.get("deal_seq", 0), maks) + 1;
    bstore.set("deal_seq", n);
    return n;
  };
  const dealById = (id) => pipeline().find((d) => d.id === id) || null;
  const dealKlien = (nama) => pipeline().filter((d) => sama(d.klien, nama));
  const meetingKlien = (nama) => jadwal().filter((m) => sama(m.klien, nama));

  // Deal menang = kontrak. "Klien berjalan" = kontrak yang proyeknya belum ditandai selesai
  // (termasuk yang masih "menunggu_dp", supaya Finance bisa menerbitkan invoice DP-nya).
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
    return bacaDB("creative_proyek") || [];
  }

  // ---------- Data dari HRIS Finance (hanya dibaca) ----------
  // Ringkasan piutang menurut filter. ada=false kalau halaman Utang & Piutang belum pernah dibuka (datanya belum dibuat).
  function ringkasPiutang(filter) {
    const db = bacaDB("hris_utangpiutang");
    const semua = db && Array.isArray(db.items) ? db.items : [];
    const items = semua
      .filter((i) => i.tipe === "piutang" && filter(i))
      .map((i) => {
        const dibayar = (i.bayar || []).reduce((a, b) => a + b.jumlah, 0);
        const sisa = Math.max(0, i.jumlah - dibayar);
        const hari = -selisih(i.tempo); // > 0 = lewat jatuh tempo
        return {
          id: i.id,
          no: i.no,
          dealId: i.dealId,
          lepas: !i.dealId, // true = invoice di luar kontrak pipeline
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
  // Piutang klien (nama = null -> semua piutang)
  const piutang = (nama) =>
    ringkasPiutang((i) => nama == null || sama(i.pihak, nama));
  // Piutang satu kontrak (berdasarkan dealId)
  const piutangDeal = (dealId) => ringkasPiutang((i) => i.dealId === dealId);

  // Biaya anggaran per proyek (dari HRIS Finance, hanya dibaca)
  function anggaranProyek(dealId) {
    const db = bacaDB("hris_anggaran");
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

  // ---------- Aturan pembayaran kontrak: DP min 50% & pelunasan 15–30 hari ----------
  const batasTempo = (n) =>
    Math.min(
      TEMPO_MAX,
      Math.max(TEMPO_MIN, Math.round(Number(n)) || TEMPO_DEFAULT),
    );

  // Status pembayaran satu kontrak (deal menang). Semua angka dihitung dari piutang HRIS Finance.
  function statusBayar(d) {
    const nilai = d.nilai || 0;
    const p = piutangDeal(d.id);
    const dpMin = Math.ceil(nilai * DP_MIN);
    const dibayar = p.dibayar;
    const sisa = Math.max(0, nilai - dibayar);
    const selesai = d.proyek === "selesai";
    const tempoHari = batasTempo(d.tempoHari);
    const batasDP = tambah(d.tutup, DP_TEMPO_HARI);
    const tempoPelunasan =
      selesai && d.tglSelesai ? tambah(d.tglSelesai, tempoHari) : null;

    const dpOk = dibayar >= dpMin;
    const lunas = nilai > 0 && sisa === 0;
    const hariTelat = tempoPelunasan ? -selisih(tempoPelunasan) : 0;
    const telat = !lunas && hariTelat > 0;
    const dpTelat = !dpOk && !selesai && selisih(batasDP) < 0;
    const pelanggaranDP =
      p.ada && !dpOk && (d.proyek === "berjalan" || selesai);

    let fase, label;
    if (lunas) {
      fase = "lunas";
      label = "Lunas";
    } else if (selesai) {
      fase = telat ? "pelunasan_telat" : "menunggu_pelunasan";
      label = telat
        ? "Pelunasan telat " + hariTelat + " hari"
        : tempoPelunasan
          ? "Menunggu pelunasan · jatuh tempo " + tgl(tempoPelunasan)
          : "Menunggu pelunasan";
    } else if (dpOk) {
      fase = "berjalan";
      label = "DP terpenuhi · proyek berjalan";
    } else {
      fase = "menunggu_dp";
      label = "Menunggu DP (min " + Math.round(DP_MIN * 100) + "%)";
    }

    return {
      dealId: d.id,
      klien: d.klien,
      nilai,
      dpMin,
      dibayar,
      sisa,
      dpPersen: nilai ? Math.min(100, Math.round((dibayar / nilai) * 100)) : 0,
      dpOk,
      batasDP,
      dpTelat,
      tempoHari,
      tglSelesai: d.tglSelesai || null,
      tempoPelunasan,
      hariTelat,
      telat,
      lunas,
      fase,
      label,
      pelanggaranDP,
      dataFinance: p.ada,
    };
  }

  const alasanDP = (s) =>
    "DP baru " +
    rp(s.dibayar) +
    " dari minimal " +
    rp(s.dpMin) +
    " (" +
    Math.round(DP_MIN * 100) +
    "% × " +
    rp(s.nilai) +
    ").";

  // Boleh dimulai/dikerjakan? Hanya kalau DP >= 50% sudah tercatat di Finance.
  function bolehMulai(d) {
    const s = statusBayar(d);
    return { ok: s.dpOk, alasan: s.dpOk ? "" : alasanDP(s), status: s };
  }

  // Rencana termin untuk invoice di HRIS Finance (DP + pelunasan). Pakai ini saat membuat invoice supaya
  // jumlah dan jatuh tempo selalu mengikuti aturan. tempo pelunasan = null sampai proyek ditandai selesai.
  function rencanaTermin(d) {
    const dpMin = Math.ceil((d.nilai || 0) * DP_MIN);
    const tempoHari = batasTempo(d.tempoHari);
    return [
      {
        kode: "dp",
        nama: "DP " + Math.round(DP_MIN * 100) + "%",
        jumlah: dpMin,
        tempo: tambah(d.tutup, DP_TEMPO_HARI),
        syarat: "Wajib masuk sebelum proyek berjalan",
      },
      {
        kode: "pelunasan",
        nama: "Pelunasan",
        jumlah: (d.nilai || 0) - dpMin,
        tempo: d.tglSelesai ? tambah(d.tglSelesai, tempoHari) : null,
        syarat: "Maksimal " + tempoHari + " hari setelah proyek selesai",
      },
    ];
  }

  // Menyelaraskan status proyek dengan pembayaran:
  //  - DP >= 50% sudah masuk        -> "berjalan"
  //  - DP belum cukup               -> "menunggu_dp" (yang sudah "berjalan" hanya diturunkan
  //                                    kalau data Finance memang ada, supaya tidak salah turun
  //                                    saat halaman Utang & Piutang belum pernah dibuka)
  // Proyek "selesai" tidak diubah. Aman dipanggil berulang (halaman BD/Finance saat dibuka atau setelah bayar).
  function sinkronProyek() {
    const list = pipeline();
    let mulai = 0,
      tahan = 0,
      ubah = false;
    list.forEach((d) => {
      if (d.tahap !== "menang" || d.proyek === "selesai") return;
      const s = statusBayar(d);
      let baru = d.proyek;
      if (s.dpOk) baru = "berjalan";
      else if (!d.proyek || (d.proyek === "berjalan" && s.dataFinance))
        baru = "menunggu_dp";
      if (baru === d.proyek) return;
      if (baru === "berjalan") {
        d.tglMulai = tglKey(TODAY);
        mulai++;
      } else tahan++;
      d.proyek = baru;
      ubah = true;
    });
    if (ubah) simpanPipeline(list);
    return { mulai, tahan };
  }

  // Deal resmi dimenangkan: proyek masuk "menunggu_dp" sampai DP min 50% terbayar.
  function tandaiMenang(id, tempoHari) {
    const list = pipeline();
    const d = list.find((x) => x.id === id);
    if (!d) return { ok: false, alasan: "Deal tidak ditemukan." };
    if (!isAktifDeal(d))
      return {
        ok: false,
        alasan: "Deal ini sudah " + namaTahap(d.tahap).toLowerCase() + ".",
      };
    d.tahap = "menang";
    d.tutup = tglKey(TODAY);
    d.proyek = "menunggu_dp";
    d.tempoHari = batasTempo(tempoHari == null ? TEMPO_DEFAULT : tempoHari);
    simpanPipeline(list);
    pastikanKlien(d.klien, { kontak: d.kontak || "" });
    return { ok: true, deal: d, termin: rencanaTermin(d) };
  }

  // Atur tenggat pelunasan (15–30 hari setelah selesai). Hanya sebelum proyek ditandai selesai.
  function aturTempo(id, hari) {
    const list = pipeline();
    const d = list.find((x) => x.id === id);
    if (!d || d.tahap !== "menang")
      return { ok: false, alasan: "Hanya untuk deal yang sudah menang." };
    if (d.proyek === "selesai")
      return {
        ok: false,
        alasan: "Proyek sudah selesai, tenggat tidak bisa diubah.",
      };
    d.tempoHari = batasTempo(hari);
    simpanPipeline(list);
    return {
      ok: true,
      tempoHari: d.tempoHari,
      dibatasi: Number(hari) !== d.tempoHari,
    };
  }

  // Tandai proyek selesai -> mulai hitung tenggat pelunasan. Ditolak kalau DP belum 50%.
  function tandaiSelesai(id, tglSelesai) {
    const list = pipeline();
    const d = list.find((x) => x.id === id);
    if (!d || d.tahap !== "menang")
      return { ok: false, alasan: "Deal belum berstatus menang." };
    if (d.proyek === "selesai")
      return { ok: false, alasan: "Proyek sudah ditandai selesai." };
    const s = statusBayar(d);
    if (!s.dpOk) return { ok: false, alasan: alasanDP(s) };
    d.proyek = "selesai";
    d.tglSelesai = tglSelesai || tglKey(TODAY);
    d.tempoHari = batasTempo(d.tempoHari);
    simpanPipeline(list);
    return {
      ok: true,
      tglSelesai: d.tglSelesai,
      tempoHari: d.tempoHari,
      tempoPelunasan: tambah(d.tglSelesai, d.tempoHari),
      sisa: s.sisa,
    };
  }

  // Status semua kontrak (untuk tabel/dashboard)
  const daftarStatus = () =>
    kontrak().map((d) => ({ deal: d, ...statusBayar(d) }));

  // Daftar peringatan pembayaran untuk dashboard BD / Finance.
  // tingkat: "merah" (perlu tindakan sekarang) atau "kuning" (perlu diperhatikan)
  function peringatan() {
    const hasil = [];
    kontrak().forEach((d) => {
      const s = statusBayar(d);
      const add = (jenis, tingkat, teks) =>
        hasil.push({ dealId: d.id, klien: d.klien, jenis, tingkat, teks });
      if (s.lunas) return;
      if (s.pelanggaranDP)
        add(
          "pelanggaran_dp",
          "merah",
          "Proyek jalan tanpa DP 50%. " + alasanDP(s),
        );
      if (s.fase === "menunggu_dp")
        add(
          s.dpTelat ? "dp_telat" : "menunggu_dp",
          s.dpTelat ? "merah" : "kuning",
          (s.dpTelat ? "DP telat" : "Menunggu DP") + " · " + alasanDP(s),
        );
      if (s.fase === "pelunasan_telat")
        add(
          "pelunasan_telat",
          "merah",
          "Pelunasan telat " + s.hariTelat + " hari · sisa " + rp(s.sisa),
        );
      if (s.fase === "menunggu_pelunasan" && s.tempoPelunasan) {
        const sisaHari = selisih(s.tempoPelunasan);
        if (sisaHari <= SEGERA_HARI)
          add(
            "pelunasan_segera",
            "kuning",
            "Pelunasan jatuh tempo " +
              (sisaHari <= 0 ? "hari ini" : sisaHari + " hari lagi") +
              " · sisa " +
              rp(s.sisa),
          );
      }
    });
    return hasil;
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
.kb-tag{display:inline-block;font-size:11.5px;font-weight:800;border:2px solid var(--ink,#111);border-radius:99px;padding:1px 9px;background:#fff}
.kb-tag.merah{background:#ff6b6b}
.kb-tag.kuning{background:#ffd23f}
.kb-tag.hijau{background:#7bd88f}
@media(max-width:560px){.kb-amt{text-align:left}}`;
    document.head.appendChild(s);
  }

  // ---------- Data awal (dummy) ----------
  // Pegawai BD diambil dari EMP. Nama klien sengaja sama dengan klien di proyek Creative dan di HRIS Finance.
  // Kolom deal   : [id, klien, kontak, layanan, nilai, tahap, hari tutup (dari hari ini), catatan, tambahan]
  // Kolom meeting: [id, judul, klien, hari, mulai, selesai, tempat, tambahan]
  // Kolom klien  : [id, nama, industri, kontak, telp, email, alamat, catatan, hari "sejak"]
  function seed() {
    try {
      [
        "creative_seed",
        "creative_proyek",
        "creative_proyek_dihapus",
        "hris_utangpiutang",
        "hris_anggaran",
      ].forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
    const pic = (TIM_BD[0] || EMP[0]).id;
    const berjalan = { proyek: "berjalan", tempoHari: 30 };
    const menungguDP = { proyek: "menunggu_dp", tempoHari: 30 };
    const selesai = (hariSelesai, tempoHari) => ({
      proyek: "selesai",
      tglSelesai: plus(hariSelesai),
      tempoHari,
    });

    const DEAL = [
      [
        1,
        "Kelana Roastery",
        "Ibu Rani",
        "Campaign Ramadan + redesign logo",
        45e6,
        "nego",
        3,
        "Minta diskon paket dua proyek.",
      ],
      [
        2,
        "Elarion Trust Bank",
        "Pak Hendra",
        "Dokumentasi event kuartalan",
        28e6,
        "proposal",
        6,
        "Menunggu persetujuan anggaran dari divisi marketing.",
      ],
      [
        3,
        "Vireo Atelier",
        "Kak Dinda",
        "Paket reels 3 bulan",
        18e6,
        "proposal",
        9,
        "Proposal revisi kedua dikirim.",
      ],
      [
        4,
        "Kasetta Records",
        "Mas Bagas",
        "Video klip single baru",
        35e6,
        "kontak",
        14,
        "Jadwalkan presentasi konsep.",
      ],
      [
        5,
        "Verdant Mart",
        "Bu Maya",
        "Foto katalog musim gugur",
        12e6,
        "lead",
        18,
        "Referensi dari klien lama.",
      ],
      [
        6,
        "Halcyon Group",
        "Pak Teguh",
        "Video profil anak perusahaan",
        30e6,
        "lead",
        25,
        "Baru tanya-tanya lewat WhatsApp.",
      ],
      [
        7,
        "Wastra Kawung",
        "Bu Sekar",
        "Foto produk koleksi baru",
        15e6,
        "menang",
        -2,
        "Deal tertutup. Menunggu DP 50% sebelum handover ke Creative.",
        menungguDP,
      ],
      [
        8,
        "Grand Aurelia Hotel",
        "Pak Rudi",
        "Video promosi paket menginap",
        22e6,
        "kalah",
        -5,
        "Memilih vendor lain karena harga.",
      ],
      [
        9,
        "Tandem Coffee Lab",
        "Pak Andre",
        "Paket konten 1 bulan",
        12e6,
        "menang",
        -30,
        "Pembayaran dua termin.",
        berjalan,
      ],
      [
        10,
        "Mandala Kinetik",
        "Bu Lestari",
        "Video company profile",
        18.5e6,
        "menang",
        -12,
        "Produksi berjalan, rough cut minggu depan.",
        berjalan,
      ],
      [
        11,
        "Dinas Pariwisata Sumut",
        "Pak Surya",
        "Dokumentasi event",
        8e6,
        "menang",
        -40,
        "Event selesai, menunggu pencairan dana.",
        selesai(-10, 30),
      ],
      [
        12,
        "Meja Sembilan",
        "Kak Tiara",
        "Foto menu & produk",
        6e6,
        "menang",
        -50,
        "Lunas, klien puas.",
        selesai(-20, 15),
      ],
    ];
    simpanPipeline(
      DEAL.map(
        ([id, klien, kontak, layanan, nilai, tahap, hari, catatan, extra]) => ({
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
        }),
      ),
    );

    const MEETING = [
      [
        1,
        "Negosiasi paket Campaign Ramadan",
        "Kelana Roastery",
        1,
        "10:00",
        "11:30",
        "Kelana Roastery, Jl. Pemuda",
      ],
      [
        2,
        "Presentasi proposal dokumentasi event",
        "Elarion Trust Bank",
        3,
        "14:00",
        "15:00",
        "Kantor Elarion Trust Bank",
      ],
      [
        3,
        "Review proposal paket reels",
        "Vireo Atelier",
        5,
        "11:00",
        "12:00",
        "Google Meet",
      ],
      [
        4,
        "Presentasi konsep video klip",
        "Kasetta Records",
        10,
        "15:00",
        "16:30",
        "Studio WTX",
      ],
      [
        5,
        "Kick-off proyek foto produk batik",
        "Wastra Kawung",
        3,
        "13:00",
        "14:00",
        "Butik Wastra Kawung",
        { catatan: "Dijadwalkan; proyek mulai setelah DP 50% masuk." },
      ],
      [
        6,
        "Kick-off video company profile",
        "Mandala Kinetik",
        -9,
        "10:00",
        "11:00",
        "Kantor Mandala Kinetik",
        { catatan: "Brief disepakati, shooting dua hari." },
      ],
      [
        7,
        "Follow-up pembayaran termin 2",
        "Tandem Coffee Lab",
        2,
        "09:30",
        "10:00",
        "Google Meet",
      ],
      [
        8,
        "Konfirmasi pencairan dana dokumentasi event",
        "Dinas Pariwisata Sumut",
        4,
        "13:00",
        "14:00",
        "Kantor Dinas Pariwisata Sumut",
      ],
      [
        9,
        "Review rough cut company profile",
        "Mandala Kinetik",
        7,
        "14:00",
        "15:30",
        "Studio WTX",
      ],
      [
        10,
        "Perkenalan layanan foto katalog",
        "Verdant Mart",
        12,
        "11:00",
        "12:00",
        "Verdant Mart",
      ],
    ];
    simpanJadwal(
      MEETING.map(
        ([id, judul, klien, hari, mulai, selesai, tempat, extra]) => ({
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
        }),
      ),
    );

    const KLIEN = [
      [
        1,
        "Kelana Roastery",
        "Makanan & minuman",
        "Ibu Rani",
        "0812-3000-0101",
        "rani@kelanaroastery.example",
        "Jl. Pemuda No. 8, Medan",
        "Pemilik roastery, cepat membalas WhatsApp.",
        -75,
      ],
      [
        2,
        "Elarion Trust Bank",
        "Perbankan",
        "Pak Hendra",
        "0813-3000-0202",
        "hendra@elarionbank.example",
        "Jl. Imam Bonjol No. 21, Medan",
        "Keputusan lewat divisi marketing.",
        -60,
      ],
      [
        3,
        "Vireo Atelier",
        "Fashion",
        "Kak Dinda",
        "0821-3000-0303",
        "dinda@vireoatelier.example",
        "Jl. Ringroad No. 5, Medan",
        "",
        -45,
      ],
      [
        4,
        "Kasetta Records",
        "Musik",
        "Mas Bagas",
        "0822-3000-0404",
        "bagas@kasetta.example",
        "Jl. Gatot Subroto No. 33, Medan",
        "Suka konsep sinematik.",
        -30,
      ],
      [
        5,
        "Verdant Mart",
        "Ritel",
        "Bu Maya",
        "0852-3000-0505",
        "maya@verdantmart.example",
        "Jl. Sisingamangaraja No. 12, Medan",
        "Referensi dari klien lama.",
        -20,
      ],
      [
        6,
        "Halcyon Group",
        "Korporasi",
        "Pak Teguh",
        "0853-3000-0606",
        "teguh@halcyongroup.example",
        "Kawasan Industri Medan (KIM) II",
        "",
        -15,
      ],
      [
        7,
        "Wastra Kawung",
        "Fashion",
        "Bu Sekar",
        "0811-3000-0707",
        "sekar@wastrakawung.example",
        "Jl. Kapten Muslim No. 40, Medan",
        "Pelanggan baru, potensi proyek lanjutan.",
        -50,
      ],
      [
        8,
        "Grand Aurelia Hotel",
        "Perhotelan",
        "Pak Rudi",
        "0812-3000-0808",
        "rudi@grandaurelia.example",
        "Jl. Diponegoro No. 2, Medan",
        "Memilih vendor lain; coba dekati lagi kuartal depan.",
        -40,
      ],
      [
        9,
        "Tandem Coffee Lab",
        "Makanan & minuman",
        "Pak Andre",
        "0813-3000-0909",
        "andre@tandemcoffee.example",
        "Jl. Asia No. 17, Medan",
        "",
        -70,
      ],
      [
        10,
        "Mandala Kinetik",
        "Korporasi",
        "Bu Lestari",
        "0821-3000-1010",
        "lestari@mandalakinetik.example",
        "Jl. Sudirman No. 9, Medan",
        "Pengambil keputusan: Direktur Umum.",
        -35,
      ],
      [
        11,
        "Dinas Pariwisata Sumut",
        "Pemerintah",
        "Pak Surya",
        "0822-3000-1111",
        "surya@dispar.example",
        "Jl. Diponegoro No. 30, Medan",
        "Pencairan dana mengikuti siklus anggaran daerah.",
        -90,
      ],
      [
        12,
        "Meja Sembilan",
        "Makanan & minuman",
        "Kak Tiara",
        "0852-3000-1212",
        "tiara@mejasembilan.example",
        "Jl. Setia Budi No. 3, Medan",
        "",
        -100,
      ],
    ];
    simpanKlien(
      KLIEN.map(
        ([id, nama, industri, kontak, telp, email, alamat, catatan, hari]) => ({
          id,
          nama,
          industri,
          kontak,
          telp,
          email,
          alamat,
          catatan,
          sejak: plus(hari),
        }),
      ),
    );

    bstore.set("riwayat", 0);
    bstore.set("deal_seq", 0);
    bstore.set("seed", VERSI_SEED);
    bstore.set("minggu", mingguKe(tglKey(TODAY)));
  }

  // Data lama (sebelum ada aturan DP/pelunasan) dilengkapi sekali: tenggat default & tanggal selesai.
  function lengkapiKontrakLama() {
    const list = pipeline();
    const hariIni = tglKey(TODAY);
    let ubah = false;
    list.forEach((d) => {
      if (d.tahap !== "menang") return;
      if (!d.tempoHari) {
        d.tempoHari = TEMPO_DEFAULT;
        ubah = true;
      }
      if (d.proyek === "selesai" && !d.tglSelesai) {
        const k = tambah(d.tutup, 21);
        d.tglSelesai = k > hariIni ? hariIni : k;
        ubah = true;
      }
    });
    if (ubah) simpanPipeline(list);
  }

  // ---------- Seed mingguan ----------
  // Pool nama klien baru untuk generate mingguan: [nama, industri]
  const NAMA_BARU = [
    ["Lunara Skincare", "Kecantikan"],
    ["Rimba Outdoor", "Outdoor & olahraga"],
    ["Oraga Fitness", "Olahraga"],
    ["Kintsugi Ceramics", "Kreatif"],
    ["Pixel & Pine", "Kreatif"],
    ["Sagara Seafood", "Makanan & minuman"],
    ["Zenith Dental", "Kesehatan"],
    ["Tamarind Boutique Hotel", "Perhotelan"],
    ["Ketupat Labs", "Teknologi"],
    ["Solstice Surf Camp", "Pariwisata"],
    ["Bumi Aksara Kids", "Pendidikan"],
    ["Garasi Neon", "Otomotif"],
    ["Akar Wangi Spa", "Kecantikan"],
    ["Duren Kingdom", "Makanan & minuman"],
    ["Loka Tenun", "Fashion"],
    ["Rakata Adventure", "Pariwisata"],
    ["Hanami Ramen House", "Makanan & minuman"],
    ["Orbit Gadget Hub", "Ritel"],
    ["Aruna Wellness Studio", "Kecantikan"],
    ["Lentera Edukasi", "Pendidikan"],
    ["Harum Manis Cake", "Makanan & minuman"],
    ["Tirta Nusantara Water", "Distribusi"],
    ["Gelora Sport Center", "Olahraga"],
    ["Batu Giok Gallery", "Kreatif"],
    ["Mitra Farma Sehat", "Kesehatan"],
    ["Cakra Logistik", "Logistik"],
    ["Sinar Fajar Optik", "Ritel"],
    ["Mentari Daycare", "Pendidikan"],
    ["Rasa Kampung Catering", "Makanan & minuman"],
    ["Atlas Property Group", "Properti"],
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
  // Deal yang menang masuk "menunggu_dp"; naik ke "berjalan" oleh sinkronProyek() setelah DP 50% tercatat di Finance.
  function simMingguBD(w, ring) {
    const t = senin(w),
      r = buatRng(w * 7919 + 101),
      pic = (TIM_BD[0] || EMP[0]).id,
      deals = pipeline(),
      mts = jadwal(),
      klien = daftarKlien();
    let menangMinggu = 0;
    const baruMenang = [];

    // 1) deal aktif maju/kalah; proyek yang sedang berjalan bisa selesai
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
            if (
              menangMinggu < 1 &&
              !deals.some(
                (x) =>
                  x.tahap === "menang" &&
                  sama(x.klien, d.klien) &&
                  [t, tambah(t, 4)].some(
                    (s) => s.slice(0, 7) === x.tutup.slice(0, 7),
                  ),
              )
            ) {
              d.tahap = "menang";
              d.proyek = "menunggu_dp";
              d.tempoHari = TEMPO_DEFAULT;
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
        (d.proyek || "berjalan") === "berjalan" && // yang masih menunggu DP tidak bisa selesai
        d.tutup <= tambah(t, -35) &&
        r() < 0.5
      ) {
        d.proyek = "selesai";
        d.tglSelesai = tambah(t, Math.floor(r() * 5));
        d.tempoHari = batasTempo(d.tempoHari);
        ring.selesai++;
      }
    });

    // 2) lead baru (1–2 per minggu) dari klien baru atau klien lama yang sedang tidak punya deal aktif
    const nBaru = 1 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < nBaru; i++) {
      const lama = klien.filter(
        (k) =>
          !deals.some((d) => sama(d.klien, k.nama) && isAktifDeal(d)) &&
          deals.some((d) => sama(d.klien, k.nama) && d.tahap === "menang"),
      );
      let nama,
        industri = "";
      if (lama.length && r() < 0.3) nama = pilih(r, lama).nama;
      else {
        const bebas = NAMA_BARU.filter(
          ([n]) => !klien.some((k) => sama(k.nama, n)),
        );
        if (!bebas.length) continue;
        const p = pilih(r, bebas);
        nama = p[0];
        industri = p[1];
      }
      if (deals.some((d) => sama(d.klien, nama) && isAktifDeal(d))) continue;
      const opsi = LAYANAN.filter(
        ([l]) => !deals.some((d) => sama(d.klien, nama) && sama(d.layanan, l)),
      );
      if (!opsi.length) continue;
      const [lay, lo, hi] = pilih(r, opsi),
        kontak = pilih(r, KONTAK);
      if (!klien.some((k) => sama(k.nama, nama))) {
        klien.push({
          id: nextId(klien),
          nama,
          industri,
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
        id: nextDealId(),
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

    // 3) meeting: tiap deal yang sedang digarap, kick-off untuk yang baru menang, review proyek berjalan
    const buatMeeting = (judul, namaKlien, tgl0, tempat, catatan) => {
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
        catatan: catatan || "",
      });
      ring.meeting++;
    };
    const JUDUL_TAHAP = {
      kontak: "Presentasi layanan",
      proposal: "Presentasi proposal",
      nego: "Negosiasi paket",
    };
    deals.forEach((d) => {
      const adaNanti = mts.some((m) => sama(m.klien, d.klien) && m.tgl >= t);
      if (
        ["kontak", "proposal", "nego"].includes(d.tahap) &&
        !adaNanti &&
        r() < 0.7
      )
        buatMeeting(
          JUDUL_TAHAP[d.tahap] + " " + d.layanan.toLowerCase(),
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
          "Dijadwalkan; proyek mulai setelah DP 50% masuk.",
        );
      else if (
        d.tahap === "menang" &&
        d.proyek === "berjalan" &&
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

    // 4) deal tidak pernah dibuang (arsip perusahaan); hanya meeting > 75 hari yang dirapikan
    simpanPipeline(deals);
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
      mulai: 0,
    };
    for (let w = Math.max(last + 1, now - MAKS_KEJAR); w <= now; w++)
      simMingguBD(w, ring);
    ring.mulai = sinkronProyek().mulai; // proyek yang DP-nya sudah masuk langsung mulai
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
      if (rg.mulai) b.push(rg.mulai + " proyek mulai (DP masuk)");
      if (rg.kalah) b.push(rg.kalah + " kalah");
      if (rg.selesai) b.push(rg.selesai + " proyek selesai");
      if (b.length) t += " · pembaruan: " + b.join(", ");
    }
    return t;
  }

  // ---------- Riwayat proyek (arsip perusahaan) ----------
  // Deal "Menang" tiap bulan sejak Januari MIN_YEAR sampai hari ini, supaya pendapatan Finance wajar dan Creative punya arsip proyek.
  // Deterministik per bulan (rng tetap), dibuat SEKALI (penanda "riwayat"), dan tidak pernah dibuang.
  // Proyek yang tanggal selesainya sudah lewat = "selesai" (pelunasan dibayar oleh Finance sesuai aturan 15–30 hari); sisanya "berjalan".
  const VERSI_RIWAYAT = 1;
  const LAYANAN_RIWAYAT = [
    "Video company profile",
    "Iklan video (TVC)",
    "Paket konten media sosial 3 bulan",
    "Kampanye foto & video produk",
    "Dokumentasi event tahunan",
    "Video promosi + fotografi produk",
  ];
  const CATATAN_RIWAYAT = [
    "Pembayaran dua termin.",
    "Klien puas, ada peluang repeat order.",
    "Revisi minimal, selesai sesuai jadwal.",
    "Brief jelas, produksi lancar.",
  ];
  function buatRiwayat() {
    if (bstore.get("riwayat", 0) === VERSI_RIWAYAT) return;
    const deals = pipeline(),
      hi = tglKey(TODAY),
      pic = (TIM_BD[0] || EMP[0]).id;
    let id = Math.max(
      bstore.get("deal_seq", 0),
      deals.reduce((m, x) => Math.max(m, x.id), 0),
    );
    const baru = NAMA_BARU.filter(
      ([n]) => !daftarKlien().some((k) => sama(k.nama, n)),
    );
    const dipakai = [
      ...new Set(deals.filter((d) => d.tahap === "menang").map((d) => d.klien)),
    ];
    const sisaLayanan = (nm) =>
      LAYANAN_RIWAYAT.filter(
        (l) => !deals.some((d) => sama(d.klien, nm) && sama(d.layanan, l)),
      );
    let bi = 0;
    for (let y = MIN_YEAR; y <= TODAY.getFullYear(); y++)
      for (let m = 0; m < 12; m++) {
        if (y === TODAY.getFullYear() && m > TODAY.getMonth()) break;
        const r = buatRng(y * 131 + m * 977 + 4242),
          hariBulan = new Date(y, m + 1, 0).getDate(),
          kini = y === TODAY.getFullYear() && m === TODAY.getMonth(),
          akhir = kini ? TODAY.getDate() : hariBulan,
          n = Math.round((4 + (r() < 0.5 ? 1 : 0)) * (akhir / hariBulan)),
          bulan = tglKey(new Date(y, m, 1)).slice(0, 7);
        for (let i = 0; i < n; i++) {
          // klien lama yang belum punya proyek di bulan ini
          const bisa = dipakai.filter(
            (nm) =>
              sisaLayanan(nm).length &&
              !deals.some(
                (d) =>
                  d.tahap === "menang" &&
                  sama(d.klien, nm) &&
                  d.tutup.slice(0, 7) === bulan,
              ),
          );
          let nama;
          if (bi < baru.length && (!bisa.length || (bi < 12 && r() < 0.65))) {
            const [nm, industri] = baru[bi++];
            nama = nm;
            pastikanKlien(nama, { industri, kontak: pilih(r, KONTAK) });
          } else if (bisa.length) nama = pilih(r, bisa);
          else continue;
          if (!dipakai.includes(nama)) dipakai.push(nama);
          const layanan = pilih(r, sisaLayanan(nama)),
            tutup = tglKey(new Date(y, m, 1 + Math.floor(r() * akhir))),
            tglSelesai = tambah(tutup, 14 + Math.floor(r() * 22)),
            selesai = tglSelesai <= hi;
          id++;
          deals.push({
            id,
            klien: nama,
            kontak:
              (daftarKlien().find((k) => sama(k.nama, nama)) || {}).kontak ||
              pilih(r, KONTAK),
            layanan,
            nilai: bulatkan(28e6 + r() * 17e6),
            tahap: "menang",
            tutup,
            pic,
            catatan: pilih(r, CATATAN_RIWAYAT),
            proyek: selesai ? "selesai" : "berjalan",
            tempoHari: pilih(r, [15, 21, 30]),
            ...(selesai ? { tglSelesai } : { tglMulai: tutup }),
          });
        }
      }
    simpanPipeline(deals);
    bstore.set("deal_seq", id);
    bstore.set("riwayat", VERSI_RIWAYAT);
  }

  // ---------- Inisialisasi ----------
  // Data demo versi lama (tanpa klien & proyek berjalan) diganti sekali dengan data baru.
  if (bstore.get("seed") !== VERSI_SEED) seed();
  buatRiwayat();
  lengkapiKontrakLama();
  majuMinggu();
  sinkronProyek();

  // Pastikan setiap klien di pipeline/meeting punya catatan di Daftar klien.
  pipeline().forEach((d) => pastikanKlien(d.klien, { kontak: d.kontak || "" }));
  jadwal().forEach((m) => pastikanKlien(m.klien));

  window.BD = {
    // penyimpanan & helper
    bstore,
    plus,
    selisih,
    tgl,
    sama,
    rp,
    tambah,
    mingguKe,
    senin,
    hashNama,
    pilih,
    bulatkan,
    hariKerja,
    // tim, tahap, data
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
    nextDealId,
    dealById,
    dealKlien,
    meetingKlien,
    kontrak,
    klienBerjalan,
    pastikanKlien,
    proyekCreative,
    // data dari HRIS Finance
    piutang,
    piutangDeal,
    anggaranProyek,
    pasangGayaKeuangan,
    // aturan DP & pelunasan
    ATURAN: {
      dpMin: DP_MIN,
      dpTempoHari: DP_TEMPO_HARI,
      tempoMin: TEMPO_MIN,
      tempoMax: TEMPO_MAX,
      tempoDefault: TEMPO_DEFAULT,
    },
    batasTempo,
    statusBayar,
    bolehMulai,
    rencanaTermin,
    sinkronProyek,
    tandaiMenang,
    aturTempo,
    tandaiSelesai,
    daftarStatus,
    peringatan,
    // seed mingguan
    infoMinggu,
    majuMinggu,
    SEED_MINGGUAN,
  };
})();
