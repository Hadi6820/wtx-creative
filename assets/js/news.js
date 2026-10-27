// News dari Tim IT (diisi lewat BizDev/updates.html, disimpan di localStorage "wtx_news").
// Dipakai bersama oleh dashboard Creative dan BizDev.
// Butuh elemen: #news (daftar, tampil semua news dengan scroll). Tidak bergantung pada payroll.js / $.
(() => {
  const KEY = "wtx_news";
  const TAG = {
    Info: "t-acc",
    "Update sistem": "t-ok",
    Maintenance: "t-warn",
    Penting: "t-bad",
  };

  const box = document.getElementById("news");
  if (!box) return;

  // tombol "Lihat semua" sudah tidak dipakai, sembunyikan kalau masih ada di HTML
  const btn = document.getElementById("newsMore");
  if (btn) btn.style.display = "none";

  // style mandiri supaya tidak perlu mengubah styles.css tiap portal
  const st = document.createElement("style");
  st.textContent = `
    #news { max-height: 360px; overflow-y: auto; overscroll-behavior: contain; padding-right: 6px; scrollbar-width: thin; }
    #news::-webkit-scrollbar { width: 6px; }
    #news::-webkit-scrollbar-thumb { background: rgba(128,128,128,.4); border-radius: 6px; }
    #news .item:last-child { margin-bottom: 0; }
    #news .item .top2 b { font-size: 15px; font-weight: 800; }
    #news .item .meta { display: block; margin-top: 4px; }
    #newsPanel .top2 h3 { margin: 0 0 12px; }
  `;
  document.head.appendChild(st);

  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  function load() {
    try {
      const a = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(a) ? a.sort((x, y) => y.ts - x.ts) : [];
    } catch (e) {
      return [];
    }
  }

  function render() {
    const list = load();
    box.innerHTML =
      list
        .map(
          (n) => `<div class="item">
        <div class="top2">
          <b>${esc(n.title)}</b>
          <span class="tag ${TAG[n.cat] || "t-acc"}">${esc(n.cat)}</span>
        </div>
        <p>${esc(n.body)}</p>
        <span class="meta">${new Date(n.ts).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })} · ${esc(n.by || "Tim IT")}</span>
      </div>`,
        )
        .join("") || `<p class="meta">Belum ada news dari Tim IT.</p>`;
  }

  // news baru langsung muncul (event 'storage' terpicu dari tab lain) dan disegarkan tiap menit
  window.addEventListener("storage", (ev) => {
    if (ev.key === KEY) render();
  });
  setInterval(render, 60000);
  render();
})();
