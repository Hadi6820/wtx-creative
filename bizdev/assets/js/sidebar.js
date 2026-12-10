// Sidebar Team Creative — TERPISAH dari sidebar HRIS (hris/assets/js/sidebar.js).
// Syarat: auth.js dan hris/assets/js/payroll.js dimuat lebih dulu (memakai EMP, inisial, $).
// <body class="creative" data-nav="<key menu aktif>" data-base="../"> — path menu relatif terhadap root proyek.

// Karyawan yang login: cocokkan akun dari auth.js ke EMP lewat NIK, lalu nama. Jika tidak ketemu -> Creative Director.
const _u = typeof getCurrentUser === "function" ? getCurrentUser() : null;
const _nama = (x) =>
  String(x || "")
    .trim()
    .toLowerCase();
const ME = (
  EMP.find((e) => _u && _u.nik && e.nik === _u.nik) ||
  EMP.find((e) => _u && _nama(e.nama) === _nama(_u.name || _u.nama)) ||
  EMP.find((e) => e.jabatan === "Manager BizDev") ||
  EMP[0]
).id;

// [key, label, path, ikon] — tambah halaman baru cukup dengan menambah satu baris di sini
const NAV = [
  ["dashboard", "Dashboard", "bizdev/dashboard.html", "grid"],
  ["anggaran", "Anggaran", "bizdev/anggaran.html", "cashmove"],
  ["pricelist", "Master pricelist", "bizdev/pricelist.html", "price"],
  ["pipeline", "Pipeline klien", "bizdev/pipeline.html", "pipeline"],
  ["klien", "Daftar klien", "bizdev/klien.html", "klien"],
  ["tracking", "Tracking proyek", "bizdev/tracking.html", "track"],
  ["meeting", "Jadwal meeting", "bizdev/meeting.html", "meeting"],
  ["news", "News&Update", "bizdev/updates.html", "news", true],
  ["hris", "Portal HRIS", "hris/dashboard.html", "hris", true],
  ["finance", "Portal Finance", "finance/dashboard.html", "finance"],
  ["creative", "Portal Creative", "creative/dashboard.html", "creative"],
  ["portal", "Portal Pegawai", "../portal.html", "portal", true],
];

const ICON = {
  logo: `<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>`,
  grid: `<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>`,
  cashmove:
    '<path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M7 15h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v3" /><path d="M12 19h-4a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v2.5" /><path d="M15.92 13.437a2 2 0 1 0 -2.472 2.486" /><path d="M16 19h6" /><path d="M19 16l3 3l-3 3" />',
  price:
    '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  pipeline: `<path d="M3 4h18l-7 8v6l-4 2v-8z"/>`,
  klien: `<path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M21 21v-2a4 4 0 0 0-3-3.9"/>`,
  track:
    '<path d="M12 21s-6-5.3-6-10a6 6 0 0112 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.5"/>',
  meeting: `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>`,
  news: '<path d="M15 18h-5"/><path d="M18 14h-8"/><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2"/><rect width="8" height="4" x="10" y="6" rx="1"/>',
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

function renderSidebar() {
  const d = document.body.dataset,
    base = d.base || "",
    nama = _u?.name || _u?.nama || EMP.find((e) => e.id === ME).nama,
    sub = Array.isArray(_u?.status)
      ? _u.status.join(", ")
      : _u?.jabatan || _u?.role || EMP.find((e) => e.id === ME).jabatan;

  $("#side").innerHTML = `
    <div class="brand">
      <span class="logo">${svg("logo")}</span>
      BizDev WTX
    </div>

    <nav class="nav">
      ${NAV.map(([k, l, h, ic, pisah]) =>
        k === "logout"
          ? `
            <a
              href="#"
              onclick="logout(); return false;"
              class="nav-logout${pisah ? " pisah" : ""}"
            >
              ${svg(ic)}
              <span>${l}</span>
            </a>
          `
          : `
            <a
              href="${base + h}"
              ${k === d.nav ? 'aria-current="page"' : ""}
              ${pisah ? 'class="pisah"' : ""}
            >
              ${svg(ic)}
              <span>${l}</span>
            </a>
          `,
      ).join("")}
    </nav>

    <div class="me">
      <span class="av">${inisial(nama)}</span>

      <span>
        <b>${nama}</b>
        <small>${sub}</small>
      </span>
    </div>
  `;

  $("#menuBtn").innerHTML = svg("menu");
}

// Mobile: tombol menu membuka/menutup sidebar, klik di luar sidebar menutupnya
document.addEventListener("click", (ev) => {
  const side = $("#side");
  if (ev.target.closest("#menuBtn")) side.classList.toggle("open");
  else if (!ev.target.closest("#side")) side.classList.remove("open");
});
renderSidebar();
