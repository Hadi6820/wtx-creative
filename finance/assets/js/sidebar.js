// Sidebar bersama HR & Payroll (satu file di root; payroll memuatnya lewat ../sidebar.js).
// Syarat: payroll.js dimuat lebih dulu (memakai EMP, inisial, $).
// <body> memakai: data-nav="<key menu aktif>" (atau data-page jika data-nav tidak ada)
//                 data-base="../" untuk halaman di subfolder (mis. payroll/), kosongkan untuk halaman di root.
// Halaman wajib punya <aside class="side" id="side"></aside> dan <button class="menu" id="menuBtn"></button>.

// Helper inisial nama jika belum ada
if (typeof inisial !== "function") {
  window.inisial = function (nama) {
    if (!nama) return "U";
    const parts = nama.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].substring(0, 2).toUpperCase();
  };
}

// Helper selektor DOM sederhana ($)
if (typeof $ !== "function") {
  window.$ = function (selector) {
    return document.querySelector(selector);
  };
}

// Akun yang sedang login = karyawan yang jabatannya mengandung "HR" (ubah ke id tertentu jika perlu, mis. ME = 1)
// Karyawan yang login: cocokkan akun dari auth.js ke EMP lewat NIK, lalu nama. Jika tidak ketemu -> karyawan berjabatan Finance.
const _u = typeof getCurrentUser === "function" ? getCurrentUser() : null;
const _nama = (x) =>
  String(x || "")
    .trim()
    .toLowerCase();
const ME = (
  EMP.find((e) => _u && _u.nik && e.nik === _u.nik) ||
  EMP.find((e) => _u && _nama(e.nama) === _nama(_u.name || _u.nama)) ||
  EMP.find((e) => /Finance/.test(e.jabatan)) ||
  EMP[0]
).id;

// Sidebar: tambah halaman baru cukup menambah baris di NAV. Path relatif terhadap root proyek.
// [key, label, path, ikon]
const NAV = [
  ["dashkeu", "Dashboard", "finance/dashboard.html", "grid"],
  ["anggaran", "Anggaran", "finance/anggaran.html", "cashmove"],
  ["reimburse", "Reimbursement", "finance/reimbursement.html", "claim"],
  ["utang", "Utang &amp; Piutang", "finance/utang-piutang.html", "ledger"],
  ["kasbank", "Kas &amp; Bank", "finance/kas-bank.html", "bank"],
  ["laporan", "Laporan Keuangan", "finance/laporan-keuangan.html", "report"],
  ["kalkulator", "Kalkulator", "finance/kalkulator.html", "wallet"],
  // Nilai 'true' agar diberikan class "pisah"
  ["karyawan", "Pegawai", "hris/pegawai.html", "users", true],
  ["timesheet", "Timesheet", "hris/timesheet.html", "sheet"],
  // Nilai 'true' agar diberikan class "pisah"
  ["hris", "Portal HRIS", "hris/dashboard.html", "hris", true],
  ["creative", "Portal Creative", "creative/dashboard.html", "creative"],
  ["bizdev", "Portal BizDev", "bizdev/dashboard.html", "bizdev"],
  // Nilai 'true' agar diberikan class "pisah"
  ["portal", "Portal Pegawai", "../portal.html", "portal", true],
  // ["logout", "Logout", "#", "logout", true],
];

const ICON = {
  grid: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  cashmove:
    '<path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M7 15h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v3" /><path d="M12 19h-4a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v2.5" /><path d="M15.92 13.437a2 2 0 1 0 -2.472 2.486" /><path d="M16 19h6" /><path d="M19 16l3 3l-3 3" />',
  claim: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  ledger: '<path d="M7 7h13l-3-3M17 17H4l3 3"/>',
  bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8"/><path d="M3 21h18"/>',
  report:
    '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 17v-4M12 17V8M16 17v-6"/>',
  wallet:
    '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
  users:
    '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.5c2 .7 3.5 2.6 3.5 5.5"/>',
  sheet:
    '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  // TAMBAHAN: Ikon untuk Portal HRIS, Finance, Creative, BizDev, dan Logout
  portal:
    '<path d="M16.5 12V9a1 1 0 011-1h1a1 1 0 001-1V5a1 1 0 00-1-1h-13a1 1 0 00-1 1v2a1 1 0 001 1h1a1 1 0 011 1v3"/><path d="M19.38 19c1.076-1.815 1.636-4.89 1.628-6.008a1 1 0 00-1-.992H3.984a1 1 0 00-1 .984c-.03 1.86.97 5.621 2.826 7.776"/><path d="M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  hris: `<path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/>`, // Ikon people
  finance:
    '<path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M16.7 8a3 3 0 0 0 -2.7 -2h-4a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6h-4a3 3 0 0 1 -2.7 -2" /><path d="M12 3v3m0 12v3" />', // Ikon currency-dollar
  creative:
    '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.5"/>', // Ikon kameras
  bizdev: `<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>`, // Ikon bintang
  logout:
    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
};

const svg = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

// function renderSidebar() {
//   const d = document.body.dataset,
//     aktif = d.nav || d.page,
//     base = d.base || "",
//     me = EMP.find((s) => s.id === ME);
//   $("#side").innerHTML = `
//     <div class="brand"><span class="logo">${svg("clock")}</span>HRIS WTX</div>
//     <nav class="nav">${NAV.map(
//       ([k, l, h, ic]) =>
//         `<a href="${base + h}"${k === aktif ? ' aria-current="page"' : ""}>${svg(ic)}${l}</a>`,
//     ).join("")}</nav>
//     <div class="me"><span class="av">${inisial(me.nama)}</span><span><b>${me.nama}</b><small>${me.jabatan}</small></span></div>`;
//   $("#menuBtn").innerHTML = svg("menu");
// }

// Mobile: tombol menu membuka/menutup sidebar, klik di luar sidebar menutupnya
// document.addEventListener("click", (ev) => {
//   if (ev.target.closest("#menuBtn")) $("#side").classList.toggle("open");
//   else if (!ev.target.closest("#side")) $("#side").classList.remove("open");
// });

function renderSidebar() {
  const d = document.body.dataset;
  const aktif = d.nav || d.page;
  const base = d.base || "";
  const user = typeof getCurrentUser === "function" ? getCurrentUser() : null;

  const sideElement = $("#side");
  const menuBtnElement = $("#menuBtn");

  if (!sideElement) return;

  sideElement.innerHTML = `
    <div class="brand"><span class="logo">${svg("finance")}</span>Finance WTX</div>
    <nav class="nav">
      ${NAV.map(([k, l, h, ic, pisah]) => {
        // Logout
        if (k === "logout") {
          return `<a href="javascript:void(0)" onclick="event.preventDefault(); logout();" class="nav-logout${pisah ? " pisah" : ""}">${svg(ic)}<span>${l}</span></a>`;
        }

        // Menu biasa
        return `<a href="${base + h}"${k === aktif ? ' aria-current="page"' : ""}${pisah ? ' class="pisah"' : ""}>${svg(ic)}<span>${l}</span></a>`;
      }).join("")}
    </nav>

    <div class="me">
      <span class="av">${inisial(user?.name || user?.nama || "User")}</span>
      <span>
        <b>${user?.name || user?.nama || "User"}</b>
        <small>${Array.isArray(user?.status) ? user.status.join(", ") : user?.jabatan || user?.role || "Karyawan"}</small>
      </span>
    </div>`;

  if (menuBtnElement) {
    menuBtnElement.innerHTML = svg("menu");
  }
}

// Toggle Sidebar untuk Mobile
document.addEventListener("click", (ev) => {
  const side = $("#side");
  const menuBtn = $("#menuBtn");
  if (!side) return;

  if (menuBtn && ev.target.closest("#menuBtn")) {
    side.classList.toggle("open");
  } else if (!ev.target.closest("#side")) {
    side.classList.remove("open");
  }
});

// Jalankan Render Sidebar
renderSidebar();
