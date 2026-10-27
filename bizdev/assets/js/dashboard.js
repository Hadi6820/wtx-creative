// Dashboard Business Development
// Memakai data & aturan yang sama dengan HRIS:
//  - payroll.js : EMP, TODAY, TELAT_LEWAT, dayStart, hm, ringkas, targetTercapai, bonusPenuh, $, rp, inisial
//  - hris.js    : absensiGabung, esc, parseTgl, fmtRentang, cutiTersimpan, sisaCuti
//  - hr.js      : logika "status hari ini" (bekerja/istirahat/pulang/izin/alpa/belum) dipakai ulang di sini
//  - app.js     : pipeline(), jadwal(), aktifDeal(), TIM_BD, orang(), namaTahap(), labelTutup(), tgl(), selisih()
// Catatan: hr.js tidak dimuat di halaman ini (isinya merender elemen HR), jadi logikanya disalin ke bawah.

const LBL_HADIR = {
  kerja: ["Bekerja", "t-ok"],
  istirahat: ["Istirahat", "t-acc"],
  pulang: ["Sudah pulang", "t-mut"],
  izin: ["Izin", "t-warn"],
  alpa: ["Alpa", "t-bad"],
  belum: ["Belum masuk", "t-bad"],
};

const NAMA_TAHAP_CREATIVE = {
  brief: "Brief",
  pra: "Pra-produksi",
  shooting: "Shooting",
  editing: "Editing",
  review: "Review",
  selesai: "Selesai",
};
const namaTahapCreative = (k) => NAMA_TAHAP_CREATIVE[k] || k;

const sum = (arr) => arr.reduce((a, d) => a + d.nilai, 0);
const bulanIni = (s) => {
  const d = parseTgl(s);
  return (
    d.getMonth() === TODAY.getMonth() && d.getFullYear() === TODAY.getFullYear()
  );
};

// Status kehadiran tim BD hari ini, sama seperti dataHariIni() di hr.js.
// Jika hari ini akhir pekan/tanpa data, pakai hari kerja terakhir yang ada datanya.
function kehadiranTim() {
  const now = new Date(),
    nowMin = now.getHours() * 60 + now.getMinutes();
  const tg = new Date(TODAY);
  let rows = TIM_BD.map(() => undefined);
  for (let i = 0; i < 7; i++) {
    const r = TIM_BD.map((e) =>
      absensiGabung(e, tg.getMonth(), tg.getFullYear()).find(
        (x) => x.d === tg.getDate(),
      ),
    );
    if (r.some(Boolean) && tg.getDay() % 6 !== 0) {
      rows = r;
      break;
    }
    tg.setDate(tg.getDate() - 1);
  }
  const hariIni = tg.getTime() === TODAY.getTime();
  const staff = TIM_BD.map((e, i) => {
    const a = rows[i] || {};
    let st = a.st === "izin" ? "izin" : a.st === "alpa" ? "alpa" : "pulang";
    if (a.st === "hadir" && hariIni)
      st =
        nowMin < a.masuk
          ? "belum"
          : a.keluar !== undefined && nowMin >= a.keluar
            ? "pulang"
            : nowMin >= 720 && nowMin < 780
              ? "istirahat"
              : "kerja";
    if (!a.st) st = "belum";
    const hadir = a.st === "hadir" && st !== "belum";
    return {
      e,
      st,
      masuk: hadir ? a.masuk : undefined,
      keluar: hadir ? a.keluar : undefined,
    };
  });
  return { staff, tgl: tg, hariIni };
}

const barisDeal = (d) => {
  const o = orang(d.pic);
  return `<div class="row"><span class="av">${o ? esc(inisial(o.nama)) : "?"}</span>
    <span class="i"><b>${esc(d.klien)} · ${rp(d.nilai)}</b><small>${esc(d.layanan)} · ${namaTahap(d.tahap)}${o ? " · " + esc(o.nama) : ""}</small></span>${labelTutup(d)}</div>`;
};

function render() {
  const semua = pipeline();
  const akt = aktifDeal().sort((a, b) => a.tutup.localeCompare(b.tutup));
  const nanti = jadwal()
    .filter((m) => selisih(m.tgl) >= 0)
    .sort((a, b) => (a.tgl + a.mulai).localeCompare(b.tgl + b.mulai));
  const menangBulanIni = semua.filter(
    (d) => d.tahap === "menang" && bulanIni(d.tutup),
  );

  // ---- Tanggal di header (sama seperti dashboard HR) ----
  $("#sub").textContent =
    "Ringkasan pipeline klien dan jadwal meeting · " +
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  // ---- Ringkasan ----
  $("#stats").innerHTML = [
    ["Prospek aktif", akt.length],
    ["Nilai pipeline", rp(sum(akt))],
    [
      "Meeting 7 hari ke depan",
      nanti.filter((m) => selisih(m.tgl) <= 7).length,
    ],
    ["Deal menang bulan ini", menangBulanIni.length],
  ]
    .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
    .join("");

  // ---- Follow-up, meeting, prospek saya ----
  $("#followup").innerHTML =
    akt.slice(0, 6).map(barisDeal).join("") ||
    `<p class="meta">Tidak ada prospek aktif.</p>`;

  $("#meetNext").innerHTML =
    nanti
      .slice(0, 3)
      .map(
        (
          m,
        ) => `<div class="row"><span class="tag ${selisih(m.tgl) === 0 ? "t-warn" : "t-acc"}">${tgl(m.tgl)}</span>
    <span class="i"><b>${esc(m.judul)}</b><small>${esc(m.klien)} · ${esc(m.mulai)}–${esc(m.selesai)} · ${esc(m.tempat)}</small></span></div>`,
      )
      .join("") || `<p class="meta">Belum ada jadwal meeting.</p>`;

  $("#saya").innerHTML =
    akt
      .filter((d) => d.pic === ME)
      .map(barisDeal)
      .join("") || `<p class="meta">Belum ada prospek yang kamu pegang.</p>`;

  // ---- Funnel: jumlah nilai per tahap ----
  const funnel = TAHAP.filter((t) => isAktifDeal({ tahap: t[0] })).map(
    ([k, n, p]) => {
      const ds = akt.filter((d) => d.tahap === k);
      return { n, p, jml: ds.length, nilai: sum(ds) };
    },
  );
  const maks = Math.max(1, ...funnel.map((f) => f.nilai));
  $("#funnel").innerHTML =
    funnel
      .map(
        (
          f,
        ) => `<div class="fn"><div class="fn-h"><b>${f.n}</b><span>${f.jml} prospek · ${rp(f.nilai)}</span></div>
    <div class="beban"><i style="width:${Math.round((f.nilai / maks) * 100)}%"></i></div></div>`,
      )
      .join("") +
    `<div class="kv"><span>Perkiraan omzet (tertimbang peluang)</span><b>${rp(
      funnel.reduce((a, f) => a + f.nilai * f.p, 0),
    )}</b></div>`;

  // ---- Kehadiran tim BD hari ini (logika sama dengan dashboard HR) ----
  const K = kehadiranTim();
  $("#hadirNote").textContent = K.hariIni
    ? "hari ini · diperbarui tiap menit"
    : "hari kerja terakhir: " +
      K.tgl.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
  $("#hadirHariIni").innerHTML =
    K.staff
      .map((s) => {
        const sub =
          s.st === "izin"
            ? "Izin"
            : s.st === "alpa"
              ? "Tanpa keterangan"
              : s.masuk !== undefined
                ? `Masuk ${hm(s.masuk)}${s.masuk > TELAT_LEWAT ? " · terlambat" : ""}${s.st === "pulang" && s.keluar !== undefined ? " · pulang " + hm(s.keluar) : ""}`
                : "Belum absen masuk";
        return `<div class="row"><span class="av">${esc(inisial(s.e.nama))}</span>
      <span class="i"><b>${esc(s.e.nama)}</b><small>${esc(s.e.jabatan)} · ${sub}</small></span>
      <span class="tag ${LBL_HADIR[s.st][1]}">${LBL_HADIR[s.st][0]}</span></div>`;
      })
      .join("") || `<p class="meta">Belum ada anggota tim BD.</p>`;

  // ---- Tim BD: absensi bulan ini + sisa cuti + status bonus target (aturan payroll) ----
  const bl = TODAY.getMonth(),
    th = TODAY.getFullYear();
  $("#timBd").innerHTML =
    TIM_BD.map((e) => {
      const s = ringkas(e, bl, th);
      const tercapai = targetTercapai(e, bl, th);
      return `<div class="row"><span class="av">${esc(inisial(e.nama))}</span>
      <span class="i"><b>${esc(e.nama)}</b><small>Hadir ${s.hadir}/${s.hariKerja} hari · Telat ${s.telat}× · Izin ${s.izin} · Alpa ${s.alpa} · Sisa cuti ${sisaCuti(e.id, th)} hari</small></span>
      <span class="tag ${tercapai ? "t-ok" : "t-warn"}" title="Bonus target ${rp(bonusPenuh(e))}">${tercapai ? "Target tercapai" : "Target belum"}</span></div>`;
    }).join("") || `<p class="meta">Belum ada anggota tim BD.</p>`;

  // ---- Cuti & izin tim BD yang belum lewat (dari halaman Cuti & Izin di HRIS) ----
  const idBd = TIM_BD.map((e) => e.id);
  const cutiBd = cutiTersimpan()
    .filter((c) => idBd.includes(c.id) && selisih(c.selesai) >= 0)
    .sort((a, b) => a.mulai.localeCompare(b.mulai))
    .slice(0, 5);
  $("#cutiBd").innerHTML =
    cutiBd
      .map((c) => {
        const o = orang(c.id);
        const kls =
          c.status === "Disetujui"
            ? "t-ok"
            : c.status === "Ditolak"
              ? "t-bad"
              : "t-warn";
        return `<div class="row"><span class="av">${o ? esc(inisial(o.nama)) : "?"}</span>
      <span class="i"><b>${o ? esc(o.nama) : "-"}</b><small>${esc(c.jenis)} · ${fmtRentang(parseTgl(c.mulai), parseTgl(c.selesai))}</small></span>
      <span class="tag ${kls}">${esc(c.status)}</span></div>`;
      })
      .join("") ||
    `<p class="meta">Tidak ada cuti atau izin tim BD yang akan datang.</p>`;

  // ---- Klien yang sudah punya proyek di portal Creative (hanya baca) ----
  const pk = proyekCreative().filter((p) => p.tahap !== "selesai");
  const perKlien = {};
  pk.forEach((p) => {
    (perKlien[p.klien] = perKlien[p.klien] || []).push(p);
  });
  $("#klienKreatif").innerHTML =
    Object.entries(perKlien)
      .map(([k, ps]) => {
        const dekat = ps
          .slice()
          .sort((a, b) =>
            (a.deadline || "9").localeCompare(b.deadline || "9"),
          )[0];
        return `<div class="row"><span class="av">${esc(inisial(k))}</span>
      <span class="i"><b>${esc(k)}</b><small>${ps.length} proyek aktif · ${esc(dekat.judul)} (${namaTahapCreative(dekat.tahap)})</small></span>
      ${dekat.deadline ? `<span class="tag t-acc">${tgl(dekat.deadline)}</span>` : ""}</div>`;
      })
      .join("") ||
    `<p class="meta">Belum ada proyek aktif dari portal Creative.</p>`;
}

// Ganti hari otomatis & status kehadiran ikut waktu berjalan (sama seperti hr.js)
setInterval(() => {
  TODAY = dayStart(new Date());
  render();
}, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    TODAY = dayStart(new Date());
    render();
  }
});

render();
