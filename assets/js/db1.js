// Konfigurasi Supabase (Cukup ditulis 1 kali di sini)
const SUPABASE_URL = "https://kgqqgwpnmcfxzdzjibcd.supabase.co";
const SUPABASE_KEY = "sb_publishable_7xSiXTgvfkoHlvYhSdh55w_rBKMMh-Q";

// Gunakan nama variabel global (misal: window.dbClient) agar tidak bentrok dengan variabel lokal halaman
const dbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Fungsi global untuk simpan data dari halaman mana pun
async function simpanKeDatabase(namaTabel, dataObjek) {
  const { data, error } = await dbClient
    .from(namaTabel)
    .insert([dataObjek])
    .select();

  if (error) {
    console.error(`Gagal simpan ke ${namaTabel}:`, error.message);
    return { success: false, error };
  }
  return { success: true, data };
}

// Fungsi global untuk ambil data real-time
function pantauTabelRealtime(namaTabel, callbackRender) {
  // 1. Ambil data awal saat halaman dibuka
  dbClient
    .from(namaTabel)
    .select("*")
    .order("created_at", { ascending: false })
    .then(({ data, error }) => {
      if (!error && data) callbackRender(data);
    });

  // 2. Dengarkan perubahan selanjutnya secara live
  dbClient
    .channel(`realtime-${namaTabel}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: namaTabel },
      () => {
        dbClient
          .from(namaTabel)
          .select("*")
          .order("created_at", { ascending: false })
          .then(({ data }) => {
            if (data) callbackRender(data);
          });
      },
    )
    .subscribe();
}
