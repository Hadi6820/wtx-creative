// Helper tampilan bersama Business Development.
// Data, penyimpanan & seed ada di bd-data.js (objek BD), dipakai juga oleh HRIS Finance.
// Urutan script: auth.js, payroll.js (hris), sidebar.js, hris.js (hris), bd-data.js, app.js, <script halaman>
// pad2, esc, tglKey, parseTgl, absensiGabung, dll. datang dari hris/assets/js/hris.js
// Dari payroll.js: EMP, TODAY, HARI, BLN, inisial, $, rp, ringkas, targetTercapai, bonusPenuh
// Dari sidebar.js: ME

const {
  bstore,
  plus,
  selisih,
  tgl,
  TIM_BD,
  orang,
  TAHAP,
  namaTahap,
  peluang,
  isAktifDeal,
  pipeline,
  jadwal,
  daftarKlien,
  proyekCreative,
} = BD;

const aktifDeal = () => pipeline().filter(isAktifDeal);

function labelTutup(d) {
  if (d.tahap === "menang") return `<span class="tag t-ok">Menang</span>`;
  if (d.tahap === "kalah") return `<span class="tag t-bad">Kalah</span>`;
  const n = selisih(d.tutup);
  return n < 0
    ? `<span class="tag t-bad">Lewat ${-n} hari</span>`
    : n === 0
      ? `<span class="tag t-warn">Hari ini</span>`
      : n <= 3
        ? `<span class="tag t-warn">${n} hari lagi</span>`
        : `<span class="tag t-acc">${n} hari lagi</span>`;
}

// ---- Helper untuk halaman pipeline / klien / meeting ----
const bdTglPanjang = (s) => {
  const d = parseTgl(s);
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`;
};

// <option> pilihan PIC: tim BD (jika kosong, semua pegawai) + PIC yang sedang dipilih
function bdOpsiPic(terpilih) {
  const dasar = TIM_BD.length ? TIM_BD : EMP;
  const ada = new Set(dasar.map((e) => e.id));
  const lain =
    terpilih != null && !ada.has(+terpilih) ? [orang(+terpilih)] : [];
  return dasar
    .concat(lain.filter(Boolean))
    .map(
      (e) =>
        `<option value="${e.id}"${e.id === +terpilih ? " selected" : ""}>${esc(e.nama)}</option>`,
    )
    .join("");
}

// Klik di luar kotak dialog menutupnya
function bdTutupDialog(...ids) {
  ids.forEach((id) => {
    const d = document.getElementById(id);
    d.addEventListener("click", (ev) => {
      if (ev.target === d) d.close();
    });
  });
}

// Pesan singkat (banner) di atas konten, hilang sendiri
function bdInfo(teks, kelas = "") {
  const el = $("#info");
  if (!el) return;
  el.className = "info " + kelas;
  el.textContent = teks;
  el.hidden = false;
  clearTimeout(bdInfo.t);
  bdInfo.t = setTimeout(() => (el.hidden = true), 7000);
}

// Subjudul halaman BD (kecuali dashboard, yang mengatur sendiri): tambahkan info seed mingguan
(() => {
  const sub = document.getElementById("sub");
  if (sub && document.body.dataset.page !== "dashboard" && BD.SEED_MINGGUAN)
    sub.textContent += " · " + BD.infoMinggu();
})();
