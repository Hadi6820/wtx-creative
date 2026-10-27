// assets/js/auth.js - Proteksi Auth & Hak Akses Role

/**
 * Mengambil data user yang sedang login dari localStorage
 */
function getCurrentUser() {
  const isLoggedIn = localStorage.getItem("isLoggedIn");
  const userDataString = localStorage.getItem("userData");

  if (!isLoggedIn || isLoggedIn !== "true" || !userDataString) {
    return null;
  }

  try {
    return JSON.parse(userDataString);
  } catch (e) {
    return null;
  }
}

/**
 * Menghitung path relatif ke folder root/halaman tertentu berdasarkan kedalaman URL
 */
function getBasePath() {
  const path = window.location.pathname;
  if (
    path.includes("/hris/") ||
    path.includes("/finance/") ||
    path.includes("/creative/") ||
    path.includes("/bizdev/") ||
    path.includes("/client/")
  ) {
    return "../";
  }
  return "./";
}

/**
 * Pengecekan Autentikasi Otomatis & Hak Akses Role (RBAC)
 * @param {Array<string>} allowedRoles - Daftar role yang boleh mengakses halaman ini
 */
function requireAuth(allowedRoles = []) {
  const user = getCurrentUser();
  const base = getBasePath();
  const loginUrl = `${base}login.html`;
  const forbiddenUrl = `${base}error/403.html`;

  // 1. Jika belum login, kepental ke halaman Login
  if (!user) {
    window.location.replace(loginUrl);
    return;
  }

  // 2. CEO selalu memiliki akses penuh ke semua halaman
  if (user.status && user.status.includes("CEO")) {
    return;
  }

  // 3. Pengecekan Hak Akses Halaman
  if (allowedRoles.length > 0 && user.status) {
    // Cek apakah user punya minimal salah satu role yang diizinkan
    const hasPermission = user.status.some((role) =>
      allowedRoles.includes(role),
    );

    // Jika TIDAK PUNYA AKSES (misal: Bebek yang cuma 'Admin' mau buka page 'HeadHRD')
    if (!hasPermission) {
      // Langsung lemparkan / kepental ke halaman Error 403 Forbidden
      window.location.replace(forbiddenUrl);
    }
  }
}

/**
 * Fungsi Logout (Hapus sesi login & Redirect ke Login)
 */
function logout() {
  // Hanya hapus sesi login. localStorage.clear() sebelumnya ikut menghapus SEMUA data aplikasi
  // (hris_anggaran, hris_utangpiutang, hris_reimburse, hris_kasbank, bd_..., absensi, cuti, dst.),
  // sehingga user berikutnya yang login melihat data kosong.
  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("userData");
  sessionStorage.clear();
  window.location.replace(`${getBasePath()}login.html`);
}

// BFCache Protection (Tombol Back Browser)
window.addEventListener("pageshow", function (event) {
  if (
    event.persisted ||
    (window.performance && window.performance.navigation.type === 2)
  ) {
    const user = getCurrentUser();
    if (!user) {
      window.location.replace(`${getBasePath()}login.html`);
    }
  }
});
