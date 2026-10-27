document.addEventListener("DOMContentLoaded", function () {
  // 1. Cek jika user sudah login
  const isLoggedIn = localStorage.getItem("isLoggedIn");
  const userDataString = localStorage.getItem("userData");

  if (isLoggedIn === "true" && userDataString) {
    try {
      const user = JSON.parse(userDataString);
      redirectByUserRole(user);
      return;
    } catch (e) {
      localStorage.clear();
    }
  }

  const loginForm = document.getElementById("loginForm");
  const usernameInput = document.getElementById("username");
  const passwordInput = document.getElementById("password");
  const togglePasswordBtn = document.getElementById("togglePassword");
  const loginMessage = document.getElementById("loginMessage");
  const loginButton = document.getElementById("loginButton");

  // Show / Hide Password
  if (togglePasswordBtn && passwordInput) {
    togglePasswordBtn.addEventListener("click", function () {
      const isPassword = passwordInput.type === "password";
      passwordInput.type = isPassword ? "text" : "password";

      togglePasswordBtn.setAttribute(
        "aria-label",
        isPassword ? "Hide password" : "Show password",
      );
    });
  }

  // Submit Form Login
  if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();

      const inputUsername = usernameInput.value.trim();
      const inputPassword = passwordInput.value;

      const found = users.find(
        (user) =>
          user.username === inputUsername && user.password === inputPassword,
      );

      if (found) {
        localStorage.setItem("isLoggedIn", "true");
        localStorage.setItem("userData", JSON.stringify(found));

        loginMessage.style.color = "var(--accent)";
        loginMessage.textContent = "Login berhasil! Mengalihkan...";

        if (loginButton) loginButton.classList.add("loading");

        setTimeout(() => {
          redirectByUserRole(found);
        }, 800);
      } else {
        loginMessage.style.color = "#ff7272";
        loginMessage.textContent = "Username atau password salah.";
      }
    });
  }

  // =====================================================================
  // CATATAN: SISTEM LAMA (SUDAH TIDAK DIPAKAI)
  // Sistem lama mengarahkan user ke dashboard berbeda sesuai role
  // (HRIS / Creative / BizDev), dan CEO / user multi-role mendapat popup
  // untuk memilih platform. Sekarang semua sudah digabung dalam satu
  // portal utama (portal.html), jadi bagian ini di-comment dan disimpan
  // hanya sebagai arsip. Lihat SISTEM BARU di bawah.
  // =====================================================================

  // // Fungsi Redirect Berdasarkan Role (SISTEM LAMA)
  // function redirectByUserRole(user) {
  //   const roles = user.status || [];
  //
  //   // Definisi pengelompokan role
  //   const hasHRAccess = roles.some((r) => ["IT", "HR", "Finance"].includes(r));
  //   const hasCreativeAccess = roles.some((r) =>
  //     ["Creative", "Director", "IT"].includes(r),
  //   );
  //   const hasBizDevAccess = roles.some((r) => ["BizDev", "IT"].includes(r));
  //
  //   // 1. Jika CEO atau punya akses ke kedua platform (HRIS & Creative)
  //   if (
  //     roles.includes("CEO") ||
  //     (hasHRAccess && hasCreativeAccess && hasBizDevAccess)
  //   ) {
  //     showDashboardModal([
  //       { label: "Dashboard HRIS", url: "portal.html" },
  //       { label: "Dashboard Creative", url: "portal.html" },
  //       {
  //         label: "Dashboard Business Development",
  //         url: "portal.html",
  //       },
  //     ]);
  //   }
  //   // 2. Akses khusus platform HRIS
  //   else if (hasHRAccess) {
  //     window.location.replace("portal.html");
  //   }
  //   // 3. Akses khusus platform Creative (Termasuk Director)
  //   else if (hasCreativeAccess) {
  //     window.location.replace("portal.html");
  //   }
  //   // 4. Akses khusus platform Business Development
  //   else if (hasBizDevAccess) {
  //     window.location.replace("portal.html");
  //   }
  //   // 5. Role tidak dikenal
  //   else {
  //     loginMessage.style.color = "#ff7272";
  //     loginMessage.textContent = "Akses ditolak: Status role tidak valid.";
  //   }
  // }

  // // Modal Pilihan Dashboard untuk CEO (SISTEM LAMA)
  // function showDashboardModal(dashboards) {
  //   let modal = document.getElementById("dashboardModal");
  //
  //   if (!modal) {
  //     modal = document.createElement("div");
  //     modal.id = "dashboardModal";
  //     modal.style.cssText = `
  //       position: fixed;
  //       inset: 0;
  //       background: rgba(0, 0, 0, 0.8);
  //       display: flex;
  //       align-items: center;
  //       justify-content: center;
  //       z-index: 9999;
  //     `;
  //
  //     const modalContent = document.createElement("div");
  //     modalContent.style.cssText = `
  //       background: var(--card, #151617);
  //       padding: 30px;
  //       border-radius: 12px;
  //       border: 1px solid var(--border, rgba(255,255,255,0.2));
  //       text-align: center;
  //       max-width: 340px;
  //       width: 90%;
  //       color: white;
  //     `;
  //
  //     modalContent.innerHTML = `<h3 style="margin-bottom: 20px; font-size: 18px;">Pilih Platform Accessible</h3><div id="dashboardOptions" style="display:flex; flex-direction:column; gap:12px;"></div>`;
  //     modal.appendChild(modalContent);
  //     document.body.appendChild(modal);
  //   }
  //
  //   const optionsContainer = document.getElementById("dashboardOptions");
  //   optionsContainer.innerHTML = "";
  //
  //   dashboards.forEach((dash) => {
  //     const btn = document.createElement("button");
  //     btn.textContent = dash.label;
  //     btn.style.cssText = `
  //       padding: 12px;
  //       background: var(--accent, #d8ff3e);
  //       color: #000;
  //       border: none;
  //       border-radius: 6px;
  //       font-weight: 700;
  //       cursor: pointer;
  //       transition: 0.2s;
  //     `;
  //     btn.onclick = () => {
  //       window.location.replace(dash.url);
  //     };
  //     optionsContainer.appendChild(btn);
  //   });
  // }

  // =====================================================================
  // SISTEM BARU
  // Semua user yang berhasil login langsung diarahkan ke portal.html.
  // Pemilihan menu / platform (HRIS, Creative, BizDev) dilakukan di dalam
  // portal.html, dan hak akses per halaman tetap dijaga oleh requireAuth()
  // di auth.js.
  // =====================================================================

  function redirectByUserRole(user) {
    const roles = user.status || [];

    // Role tidak dikenal / kosong -> akses ditolak
    if (roles.length === 0) {
      localStorage.clear();
      loginMessage.style.color = "#ff7272";
      loginMessage.textContent = "Akses ditolak: Status role tidak valid.";
      if (loginButton) loginButton.classList.remove("loading");
      return;
    }

    // Semua role valid langsung masuk ke portal utama
    window.location.replace("portal.html");
  }
});
