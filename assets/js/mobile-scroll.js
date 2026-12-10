// pasang-mobile-fix.js
// Memasang mobile-scroll.css ke SEMUA halaman HTML (portal, hris, finance, creative, bizdev).
// Cara pakai (dari folder root proyek, tempat index.html berada):
//   1) taruh mobile-scroll.css dan file ini di folder root
//   2) node pasang-mobile-fix.js
// Aman dijalankan berulang: halaman yang sudah punya link tidak diubah lagi.
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const SUMBER = path.join(ROOT, "mobile-scroll.css");
const TUJUAN = path.join(ROOT, "assets", "css", "mobile-scroll.css");
const SKIP_DIR = new Set(["node_modules", ".git", "arsip", "error"]);
const SKIP_FILE = new Set(["404.html", "login.html"]);

if (!fs.existsSync(SUMBER) && !fs.existsSync(TUJUAN)) {
  console.error("mobile-scroll.css tidak ditemukan di folder ini.");
  process.exit(1);
}
fs.mkdirSync(path.dirname(TUJUAN), { recursive: true });
if (fs.existsSync(SUMBER)) fs.copyFileSync(SUMBER, TUJUAN);

let diubah = 0,
  dilewati = 0;

function jalan(dir) {
  for (const nama of fs.readdirSync(dir)) {
    const p = path.join(dir, nama);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (!SKIP_DIR.has(nama)) jalan(p);
    } else if (nama.endsWith(".html") && !SKIP_FILE.has(nama)) {
      proses(p);
    }
  }
}

function proses(file) {
  let html = fs.readFileSync(file, "utf8");
  if (html.includes("mobile-scroll.css") || !html.includes("</head>")) {
    dilewati++;
    return;
  }
  let rel = path.relative(path.dirname(file), TUJUAN).split(path.sep).join("/");
  const tag = `    <link rel="stylesheet" href="${rel}" />\n  `;
  html = html.replace("</head>", tag + "</head>");
  fs.writeFileSync(file, html);
  diubah++;
  console.log("dipasang:", path.relative(ROOT, file));
}

jalan(ROOT);
console.log(`\nSelesai: ${diubah} halaman dipasang, ${dilewati} dilewati.`);
