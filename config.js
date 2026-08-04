/* ═══════════════════════════════════════════════
   AlfaPet — Supabase bağlantı ayarları

   Bu iki değeri Supabase panelinden alıp buraya yapıştırın:
   Project Settings → API → "Project URL" ve "anon public" anahtarı.

   Not: anon anahtarı gizli değildir, tarayıcıda görünmesi normaldir.
   Veriyi koruyan şey veritabanındaki RLS kuralları (setup.sql).
   ═══════════════════════════════════════════════ */
window.ALFAPET_CONFIG = {
  url:     'BURAYA_PROJECT_URL',   // örn. https://abcdefgh.supabase.co
  anonKey: 'BURAYA_ANON_KEY'       // örn. eyJhbGciOi...
};
