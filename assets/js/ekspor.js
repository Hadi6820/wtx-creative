// assets/js/ekspor.js — Unduh Excel (.xlsx) berformat tabel rapi untuk semua portal (HRIS, Finance, Creative, BizDev).
// Pakai: EKSPOR.unduh({ dokumen, periode, info:[...], sheets:[{ nama, judul, info:[...], kolom:[...], baris:[...], filter }] })
//   kolom : { h:"Judul kolom", w:lebar, t:"tx|tgl|rp|n|dec", al:"center", wrap:true }
//   baris : array nilai = baris biasa | { sec:"Judul bagian" } = pita bagian | { jml:[...] } = baris total (tebal)
//   tgl   : isi dengan string "YYYY-MM-DD"
// Nama file otomatis: "<Portal> - <dokumen> - <periode>.xlsx"; portal dibaca dari folder halaman.
(() => {
  const LIB =
    "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js";
  const BULAN = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  const PORTAL = [
    ["/creative/", "Creative"],
    ["/bizdev/", "BizDev"],
    ["/finance/", "Finance"],
    ["/hris/", "HRIS"],
  ];
  const pad = (n) => String(n).padStart(2, "0");

  const portal = () => {
    const p = location.pathname.toLowerCase();
    const x = PORTAL.find(([k]) => p.includes(k));
    return x ? x[1] : "WTX";
  };
  const pencetak = () => {
    let u = null;
    try {
      u = getCurrentUser();
    } catch (e) {}
    if (!u) return "—";
    const nama = u.name || u.nama || u.username || "—";
    const peran = Array.isArray(u.status) ? u.status.join(", ") : "";
    return peran ? nama + " (" + peran + ")" : nama;
  };
  const waktu = () => {
    const d = new Date();
    return (
      d.getDate() +
      " " +
      BULAN[d.getMonth()] +
      " " +
      d.getFullYear() +
      ", " +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  };
  const tglObj = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  };
  const tglTeks = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ""));
    return m ? m[3] + "/" + m[2] + "/" + m[1] : s == null ? "" : s;
  };
  const bersih = (s) =>
    String(s)
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .trim();

  const FMT = {
    rp: '"Rp" #,##0;[Red]-"Rp" #,##0;"—"',
    n: "#,##0",
    dec: "#,##0.00",
    tgl: "dd/mm/yyyy",
  };
  const KANAN = ["rp", "n", "dec"];
  const SISI = { style: "thin", color: { argb: "FFB4B4B4" } };
  const BORDER = { top: SISI, left: SISI, bottom: SISI, right: SISI };
  const FILL = (argb) => ({
    type: "pattern",
    pattern: "solid",
    fgColor: { argb },
  });

  let muatan = null;
  const muatLib = () => {
    if (window.ExcelJS) return Promise.resolve();
    if (!muatan)
      muatan = new Promise((ok, gagal) => {
        const s = document.createElement("script");
        s.src = LIB;
        s.onload = ok;
        s.onerror = () => {
          muatan = null;
          gagal(new Error("ExcelJS gagal dimuat"));
        };
        document.head.appendChild(s);
      });
    return muatan;
  };

  function simpanFile(blob, nama) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function bangunSheet(wb, o, info, sh) {
    const kol = sh.kolom,
      n = kol.length;
    const ws = wb.addWorksheet(
      String(sh.nama)
        .replace(/[\\/?*\[\]:]/g, "-")
        .slice(0, 31),
      {
        pageSetup: {
          orientation: "landscape",
          paperSize: 9,
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      },
    );
    kol.forEach((k, i) => (ws.getColumn(i + 1).width = k.w || 16));

    let r = 1;
    const teks = (t, font) => {
      const c = ws.getCell(r, 1);
      c.value = t;
      c.font = font;
      r++;
    };
    teks(info.portal + " · " + (sh.judul || o.dokumen), {
      bold: true,
      size: 14,
    });
    teks("Periode: " + (o.periode || "—"), { size: 11 });
    (o.info || []).concat(sh.info || []).forEach((t) => teks(t, { size: 11 }));
    teks("Dicetak oleh: " + info.oleh, { size: 11 });
    teks("Tanggal cetak: " + info.waktu, { size: 11 });
    r++; // baris kosong

    // header tabel
    const hdr = r,
      hr = ws.getRow(r);
    kol.forEach((k, i) => {
      const c = hr.getCell(i + 1);
      c.value = k.h;
      c.font = { bold: true, color: { argb: "FFFFFFFF" } };
      c.fill = FILL("FF27272A");
      c.border = BORDER;
      c.alignment = {
        vertical: "middle",
        horizontal: KANAN.includes(k.t) ? "right" : "center",
        wrapText: true,
      };
    });
    hr.height = 24;
    r++;

    // isi tabel
    const isi = sh.baris.length
      ? sh.baris
      : [{ sec: "Tidak ada data pada periode ini" }];
    isi.forEach((b) => {
      const row = ws.getRow(r),
        bukanArr = !Array.isArray(b),
        sec = bukanArr && b.sec !== undefined,
        jml = bukanArr && b.jml,
        arr = Array.isArray(b) ? b : jml || [];
      for (let i = 0; i < n; i++) {
        const k = kol[i],
          c = row.getCell(i + 1);
        c.border = BORDER;
        if (sec) {
          c.fill = FILL("FFFFEDD5");
          c.font = { bold: true };
          if (i === 0) c.value = b.sec;
          continue;
        }
        const v = arr[i];
        if (v !== null && v !== undefined && v !== "") {
          if (k.t === "tgl") {
            const d = tglObj(v);
            c.value = d || v;
            if (d) c.numFmt = FMT.tgl;
          } else {
            c.value = v;
            if (FMT[k.t] && typeof v === "number") c.numFmt = FMT[k.t];
          }
        }
        c.alignment = {
          vertical: "top",
          wrapText: !!k.wrap,
          horizontal: KANAN.includes(k.t)
            ? "right"
            : k.t === "tgl" || k.al === "center"
              ? "center"
              : "left",
        };
        if (jml) {
          c.font = { bold: true };
          c.fill = FILL("FFF4F4F5");
        }
      }
      r++;
    });

    if (sh.filter && sh.baris.length) {
      ws.autoFilter = {
        from: { row: hdr, column: 1 },
        to: { row: hdr, column: n },
      };
      ws.views = [{ state: "frozen", ySplit: hdr }];
    }
    ws.pageSetup.printTitlesRow = hdr + ":" + hdr;
  }

  // Cadangan kalau pustaka Excel tidak bisa dimuat (offline): CSV bersih, tanpa baris "sep=;", tanggal dd/mm/yyyy
  function csvCadangan(o, info, nama) {
    const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
    const L = [];
    o.sheets.forEach((sh, i) => {
      if (i) L.push("");
      L.push(q(info.portal + " · " + (sh.judul || o.dokumen)));
      L.push(q("Periode: " + (o.periode || "—")));
      (o.info || []).concat(sh.info || []).forEach((t) => L.push(q(t)));
      L.push(q("Dicetak oleh: " + info.oleh));
      L.push(q("Tanggal cetak: " + info.waktu));
      L.push("");
      L.push(sh.kolom.map((k) => q(k.h)).join(";"));
      sh.baris.forEach((b) => {
        const a = Array.isArray(b) ? b : b.jml || [b.sec];
        L.push(
          sh.kolom
            .map((k, j) => q(k.t === "tgl" ? tglTeks(a[j]) : a[j]))
            .join(";"),
        );
      });
    });
    simpanFile(
      new Blob(["\ufeff" + L.join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
      nama + ".csv",
    );
    alert(
      "Pustaka Excel tidak bisa dimuat (cek koneksi internet). File diunduh sebagai CSV.",
    );
  }

  async function unduh(o) {
    if (!o || !o.sheets || !o.sheets.length) return;
    const info = {
      portal: o.portal || portal(),
      oleh: pencetak(),
      waktu: waktu(),
    };
    const nama = bersih(
      [info.portal, o.dokumen, o.periode].filter(Boolean).join(" - "),
    );
    try {
      await muatLib();
    } catch (e) {
      return csvCadangan(o, info, nama);
    }
    const wb = new ExcelJS.Workbook();
    wb.creator = info.oleh;
    wb.created = new Date();
    o.sheets.forEach((sh) => bangunSheet(wb, o, info, sh));
    const buf = await wb.xlsx.writeBuffer();
    simpanFile(
      new Blob([buf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
      nama + ".xlsx",
    );
  }

  window.EKSPOR = { unduh, portal, pencetak, waktu };
})();
