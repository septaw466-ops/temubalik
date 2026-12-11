# TEMUBALIK — Design System

## 1. Karakter Visual
Natural, elegan, minimalis, profesional, dan human-centered. Tampilan seperti produk startup yang sudah melewati proses desain matang, bukan template SaaS atau dashboard AI generik.

## 2. Identitas
- **Warna utama:** `#13527D` (biru tua TEMUBALIK)
- **Warna sekunder:** `#2879A7` (biru terang aksen)
- **Font:** Plus Jakarta Sans (400, 500, 600, 700)
- **Background:** Putih hangat dengan nuansa biru sangat terang
- **Netral:** Abu-abu dengan undertone biru
- **Teks utama:** `#111827`
- **Teks sekunder:** `#4B5563`
- **Teks lembut:** `#6B7280`

## 3. Layout
- Bangun hierarki visual yang jelas
- Gunakan whitespace secara proporsional
- Jangan menjadikan setiap bagian sebagai card
- Hindari susunan card seragam jika tidak diperlukan
- Gunakan garis pembatas tipis (`border-[#E5E7EB]` atau lebih ringan)
- Shadow secara minimal, tidak melebihi `shadow-sm`

## 4. Komponen
- **Tombol:** Ukuran dan radius proporsional (`rounded-lg`), tidak berlebih
- **Input form:** Sederhana, nyaman digunakan, `rounded-lg`
- **Ikon:** SVG konsisten, tidak menggunakan emoji sebagai dekorasi UI
- **Badge status:** Sederhana dan tidak mencolok
- **Foto barang:** Elemen visual utama pada laporan

## 5. Yang DiHindari
- Gradient berlebihan
- Glassmorphism / backdrop-blur sebagai hias
- Glow effect
- Rounded corner berlebih (`rounded-2xl`, `rounded-full` pada UI non-avatar)
- Dekorasi yang tidak memiliki fungsi
- Animasi berlebihan (`hover:-translate-y`, dll.)
- Teks pemasaran yang terdengar seperti hasil AI

## 6. Dashboard Pengguna
- Terasa seperti bagian alami dari TEMUBALIK
- Utamakan informasi laporan milik pengguna
- Statistik sederhana dan mudah dibaca
- Daftar laporan memiliki hierarki yang jelas
- Empty state terasa natural dan membantu

## 7. Responsivitas
- Nyaman di desktop, tablet, dan smartphone

## 8. Design Token (CSS Variables)
Didefinisikan di `apps/web/app/globals.css`:
- `--color-background` — background halaman
- `--color-foreground` — teks utama
- `--color-primary` — warna utama `#13527D`
- `--color-secondary` — warna sekunder `#2879A7`
- `--color-muted` — teks lembut
- `--radius` — radius standar komponen
- `--shadow` — shadow minimal