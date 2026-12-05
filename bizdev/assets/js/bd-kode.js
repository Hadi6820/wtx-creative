// bd-kode.js — Kode induk proyek ("resi") + pelacakan proyek klien (BD -> Finance -> Creative).
// Urutan script: payroll.js, sidebar.js, hris.js, bd-data.js, bd-kode.js, app.js, <script halaman>
// Format kode : WTX-YYMM-NNNN-C  (YYMM = bulan deal menang, NNNN = nomor deal, C = huruf cek)
// Kode disimpan di deal (bd_pipeline) saat deal berstatus "menang", dan tidak berubah lagi.
// Algoritma kodeDari() HARUS sama dengan kodeDari() di creative/assets/js/app.js.
(function () {
  if (typeof BD === "undefined") return;

  const CEK = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const TAHAP_CREATIVE = [
    ["brief", "Brief"],
    ["pra", "Pra-produksi"],
    ["shooting", "Shooting"],
    ["editing", "Editing"],
    ["review", "Review"],
    ["selesai", "Selesai"],
  ];
  const bacaDB = (k) => {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch (e) {
      return null;
    }
  };

  // ---------- Kode proyek ----------
  function kodeDari(d) {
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

  // Beri kode ke semua deal "menang" yang belum punya (termasuk deal hasil generate mingguan)
  function lengkapiKode() {
    const list = BD.pipeline();
    let ubah = false;
    list.forEach((d) => {
      if (d.tahap === "menang" && !d.kode) {
        d.kode = kodeDari(d);
        ubah = true;
      }
    });
    if (ubah) BD.simpanPipeline(list);
    return ubah;
  }

  // Deal menang -> kode ikut dibuat saat itu juga
  const tandaiMenangAsli = BD.tandaiMenang;
  BD.tandaiMenang = function (id, tempoHari) {
    const r = tandaiMenangAsli(id, tempoHari);
    if (r && r.ok) {
      lengkapiKode();
      r.deal = BD.dealById(id);
    }
    return r;
  };

  const dealByKode = (kode) => {
    const k = String(kode || "")
      .trim()
      .toUpperCase();
    return (
      BD.pipeline().find(
        (d) => d.tahap === "menang" && d.kode && d.kode.toUpperCase() === k,
      ) || null
    );
  };

  // Cari proyek berdasarkan kode / nama klien / layanan
  function cariProyek(q) {
    q = String(q || "")
      .trim()
      .toLowerCase();
    return BD.pipeline()
      .filter((d) => d.tahap === "menang" && d.kode)
      .filter(
        (d) =>
          !q ||
          d.kode.toLowerCase().includes(q) ||
          String(d.klien).toLowerCase().includes(q) ||
          String(d.layanan || "")
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => b.tutup.localeCompare(a.tutup));
  }

  // ---------- Pelacakan ----------
  // Semua langkah dihitung dari data yang sudah ada: deal (BD), invoice & pembayaran (Finance), proyek (Creative).
  function lacak(d) {
    if (!d) return null;
    const up = bacaDB("hris_utangpiutang"),
      items = up && Array.isArray(up.items) ? up.items : [],
      inv = items.filter((i) => i.tipe === "piutang" && i.dealId === d.id),
      invDP = inv.find((i) => i.termin === "DP"),
      invPL = inv.find((i) => i.termin === "Pelunasan"),
      cp =
        (bacaDB("creative_proyek") || []).find((p) => p.dealId === d.id) ||
        null,
      pic = cp ? BD.orang(cp.pic) : null,
      sb = BD.statusBayar(d),
      selesai = d.proyek === "selesai",
      idx = cp ? TAHAP_CREATIVE.findIndex((t) => t[0] === cp.tahap) : -1;

    // tanggal DP terpenuhi = pembayaran yang membuat total terima >= DP minimal
    const bayar = inv
      .flatMap((i) => i.bayar || [])
      .sort((a, b) => a.tgl.localeCompare(b.tgl));
    let kum = 0,
      tglDP = null;
    bayar.forEach((b) => {
      kum += b.jumlah;
      if (!tglDP && kum >= sb.dpMin) tglDP = b.tgl;
    });
    const tglLunas =
      sb.lunas && bayar.length ? bayar[bayar.length - 1].tgl : null;

    const S = [];
    const add = (judul, ok, tgl, ket) =>
      S.push({ judul, selesai: !!ok, tgl: tgl || null, ket: ket || "" });

    add(
      "Deal disepakati",
      true,
      d.tutup,
      d.layanan + " · kontrak " + BD.rp(d.nilai),
    );
    add(
      "Invoice DP diterbitkan",
      invDP,
      invDP && invDP.tgl,
      invDP
        ? invDP.no +
            " · " +
            BD.rp(invDP.jumlah) +
            " · jatuh tempo " +
            BD.tgl(invDP.tempo)
        : "Menunggu Finance menerbitkan invoice DP",
    );
    add(
      "DP diterima",
      sb.dpOk,
      tglDP,
      sb.dpOk
        ? "Diterima " + BD.rp(sb.dibayar) + " (minimal " + BD.rp(sb.dpMin) + ")"
        : "Baru " +
            BD.rp(sb.dibayar) +
            " dari minimal " +
            BD.rp(sb.dpMin) +
            " · batas " +
            BD.tgl(sb.batasDP) +
            (sb.dpTelat ? " · TERLAMBAT" : ""),
    );
    add(
      "Masuk produksi di Creative",
      cp || selesai,
      cp && d.tglMulai ? d.tglMulai : null,
      cp
        ? "Proyek terdaftar" + (pic ? " · PIC " + pic.nama : "")
        : sb.dpOk
          ? "DP terpenuhi · proyek muncul saat portal Creative dibuka"
          : "Menunggu DP terpenuhi",
    );
    TAHAP_CREATIVE.slice(0, 5).forEach(([, nama], i) =>
      add(
        nama,
        selesai || idx > i,
        null,
        cp && idx === i
          ? "Sedang dikerjakan · deadline " + BD.tgl(cp.deadline)
          : "",
      ),
    );
    add(
      "Proyek selesai",
      selesai,
      d.tglSelesai,
      selesai
        ? "Tenggat pelunasan " +
            (sb.tempoPelunasan ? BD.tgl(sb.tempoPelunasan) : "—")
        : "Pelunasan jatuh tempo " + sb.tempoHari + " hari setelah selesai",
    );
    add(
      "Invoice pelunasan ditagihkan",
      selesai && invPL,
      selesai && invPL ? d.tglSelesai : null,
      invPL
        ? invPL.no + " · " + BD.rp(invPL.jumlah)
        : "Menunggu Finance menerbitkan invoice pelunasan",
    );
    add(
      "Pelunasan diterima",
      sb.lunas,
      tglLunas,
      sb.lunas
        ? "Lunas"
        : sb.telat
          ? "Terlambat " + sb.hariTelat + " hari · sisa " + BD.rp(sb.sisa)
          : "Sisa " + BD.rp(sb.sisa),
    );

    const aktif = S.findIndex((s) => !s.selesai);
    return {
      d,
      kode: d.kode,
      steps: S,
      aktif,
      posisi: aktif >= 0 ? S[aktif].judul : "Selesai",
      persen: Math.round((S.filter((s) => s.selesai).length / S.length) * 100),
      sb,
      inv,
      cp,
      pic,
      ang: BD.anggaranProyek(d.id),
    };
  }

  Object.assign(BD, {
    TAHAP_CREATIVE,
    kodeProyek: kodeDari,
    lengkapiKode,
    dealByKode,
    cariProyek,
    lacakProyek: lacak,
  });

  lengkapiKode();
})();
