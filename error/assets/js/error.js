const HOME = "../index.html"; // tujuan tombol "Ke beranda"
const LOGIN = "../login.html"; // tujuan tombol di halaman 401

// c: warna tema | e: emoji | n: nama resmi | t: judul | d: deskripsi
// a: [label tombol utama, aksi: back|reload|login] | w: detik tunggu sebelum tombol aktif
const E = {
  400: {
    c: "#ffd23f",
    e: "🤨",
    n: "Bad Request",
    t: "Request-mu agak sus nih",
    d: "Server bingung sama permintaanmu. Coba cek lagi URL atau data yang dikirim, jangan asal gas.",
    a: ["Coba lagi", "back"],
  },
  401: {
    c: "#b79cff",
    e: "🔐",
    n: "Unauthorized",
    t: "Eits, login dulu dong",
    d: "Kamu belum masuk akun, atau sesinya udah habis. Login dulu biar bisa lanjut, kita bukan open house ya.",
    a: ["Login dulu", "login"],
  },
  403: {
    c: "#ff7a7a",
    e: "🚫",
    n: "Forbidden",
    t: "Area VIP, bestie",
    d: "Kamu udah login, tapi halaman ini bukan buat kamu. Kalau merasa ini salah, colek admin HR atau team IT ya.",
    a: ["Kembali", "back"],
  },
  404: {
    c: "#5ce1e6",
    e: "👻",
    n: "Not Found",
    t: "Halamannya ghosting kamu",
    d: "Udah dicari ke mana-mana tapi gak ketemu. Mungkin udah pindah, dihapus, atau emang gak pernah ada. Sad but true.",
    a: ["Kembali", "back"],
  },
  408: {
    c: "#ffa94d",
    e: "⏳",
    n: "Request Timeout",
    t: "Kelamaan loading, capek nunggu",
    d: "Koneksimu lemot atau server lagi ngelag, jadi request-nya keburu hangus. Tarik napas, lalu coba lagi.",
    a: ["Coba lagi", "reload"],
  },
  429: {
    c: "#ff8fd0",
    e: "🥵",
    n: "Too Many Requests",
    t: "Selow dong, jangan ngegas",
    d: "Kamu kebanyakan request dalam waktu singkat. Istirahat dulu sebentar, minum air, terus coba lagi.",
    a: ["Coba lagi", "reload"],
    w: 30,
  },
  500: {
    c: "#b6f23c",
    e: "💥",
    n: "Internal Server Error",
    t: "Servernya lagi tantrum",
    d: "Ada yang error di sisi kami, bukan salahmu. Tim teknis lagi nangis di pojokan sambil benerin.",
    a: ["Muat ulang", "reload"],
  },
  503: {
    c: "#8ecbff",
    e: "🛠️",
    n: "Service Unavailable",
    t: "Lagi maintenance, jangan di-skip",
    d: "Layanan lagi dibenerin sebentar. Balik lagi nanti ya, janji gak lama.",
    a: ["Cek lagi", "reload"],
    w: 60,
  },
};
const ALASAN = [
  "no cap, ini bukan salahmu.",
  "ini bukan red flag, cuma error biasa.",
  "vibes servernya lagi off hari ini.",
  "tenang, gak ada yang lihat kok.",
  "plot twist: kamu gak salah apa-apa.",
  // ------------------------------------------------
  'kata developer: "di laptopku jalan kok".',
  "refresh dulu, siapa tau semesta berubah.",
  "sistemnya said: not today bestie.",
  "skill issue? kayaknya server issue.",
  "bro got humbled by the system 💀",
  // ------------------------------------------------
  "tenang king, masih bisa di-retry.",
  "it's giving: server down.",
  "mungkin semestanya belum mengizinkan.",
  "jangan salahin diri sendiri, salahin backend.",
  "404: keberuntungan tidak ditemukan.",
  // ------------------------------------------------
  "coba lagi, siapa tau kali ini slay.",
  "servernya lagi kena mental.",
  "yaelah, database-nya lagi cari jati diri.",
  "we listen and we don't judge, tapi error.",
  "sabar bestie, sistemnya lagi loading aura.",
  // ------------------------------------------------
  "ini bukan bug, ini character development.",
  "gak usah panik, kita pura-pura gak lihat.",
  "technical difficulties, emotional damage.",
  "servernya lagi kena mental.",
  "yaudah, anggap aja lore.",
];

const code = document.body.dataset.code,
  d = E[code] || E[404];
const $ = (s) => document.querySelector(s);
const [label, act] = d.a;
document.title = code + " · " + d.n;
document.documentElement.style.setProperty("--c", d.c);

$("#app").innerHTML = `
  <div class="tick" aria-hidden="true"><div>${("ERROR " + code + " ✦ " + d.n.toUpperCase() + " ✦ ").repeat(14)}</div></div>
  <main>
    <div class="big" id="big" title="Klik aku 👀"><span>${code[0]}</span><span>${code[1]}</span><span>${code[2]}</span><em>${d.e}</em></div>
    <section class="card">
      <span class="pill">${code} · ${d.n}</span>
      <h1>${d.t}</h1>
      <p>${d.d}</p>
      <div class="btns">
        ${act === "login" ? `<a class="btn" href="${LOGIN}">${label}</a>` : `<button class="btn" id="go">${label}</button>`}
        <a class="btn ghost" href="${HOME}">Ke beranda</a>
      </div>
      <button class="dice" id="dice">🎲 Kasih alasan lain</button>
      <p class="why" id="why" aria-live="polite"></p>
    </section>
  </main>`;
// <nav class="more"><span>Intip error lain:</span>${Object.keys(E).map(k => `<a href="${k}.html"${k === code ? ' aria-current="page"' : ""}>${k}</a>`).join("")}</nav>

let last = -1;
function alasan() {
  let i;
  do {
    i = Math.floor(Math.random() * ALASAN.length);
  } while (i === last);
  last = i;
  $("#why").textContent = ALASAN[i];
}
alasan();
$("#dice").onclick = alasan;
$("#big").onclick = (e) => {
  const b = e.currentTarget;
  b.classList.remove("shake");
  void b.offsetWidth;
  b.classList.add("shake");
};

const go = $("#go");
if (go) {
  go.onclick = () =>
    act === "back"
      ? history.length > 1
        ? history.back()
        : (location.href = HOME)
      : location.reload();
  if (d.w) {
    // hitung mundur sebelum tombol bisa dipakai lagi
    let s = d.w;
    go.disabled = true;
    go.textContent = label + " (" + s + "s)";
    const iv = setInterval(() => {
      if (--s <= 0) {
        clearInterval(iv);
        go.disabled = false;
        go.textContent = label + " sekarang";
      } else go.textContent = label + " (" + s + "s)";
    }, 1000);
  }
}
