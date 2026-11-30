---
name: job-apply
description: Cari lowongan, siapkan cover letter, minta persetujuan, lalu kirim lamaran otomatis (bertahap, anti-ban) di JobStreet/Glints/Kalibrr lewat browser pengguna sendiri. Setup dari nol, ramah non-teknis. Gunakan saat pengguna bilang "lamar kerja otomatis", "setup job apply", "cari lowongan harian", atau "lamar 10 lowongan".
---

# Job Apply (setup dari nol, untuk pengguna non-teknis)

Semua data pribadi disimpan di `~/.job-apply/` (atau `~/.hermes/job-apply/`, Windows: `C:\Users\<nama>\.job-apply\`). Skill ini tidak berisi data siapa pun.

## Aturan mutlak
1. **Jangan pernah minta password di chat.** Pengguna login sendiri di jendela browser (Langkah 3).
2. **Tidak ada pengiriman tanpa persetujuan** pengguna atas daftar lowongan (Langkah 6).
3. **Jeda teratur per lamaran (2 menit).** Terapkan jeda 2 menit antar lamaran (~20 menit untuk kuota 10 lowongan). Berhenti total jika ada tanda pembatasan akun.
4. Jangan mengarang lowongan, pengalaman, atau keahlian. Tiap lowongan wajib punya tautan asli. Isi CV/surat hanya dari data pengguna.
5. Tolak lowongan judi online, pinjol ilegal, penipuan, atau yang minta bayar di muka.
6. Data pribadi (telepon, email) tidak dikirim ke mana pun selain formulir lamaran resmi.

## Langkah 1 - Wawancara singkat (satu per satu, bahasa awam)
Tanyakan lalu simpan ke `~/.job-apply/profile.json`:
- Nama lengkap; posisi yang dicari (boleh banyak); kata kunci skill; lokasi / remote; zona waktu.
- Rentang gaji harapan (untuk kuesioner); lama pengalaman per bidang; pendidikan terakhir; kewarganegaraan; kesiapan bergabung.
- Lokasi file CV (PDF). Salin ke `~/.job-apply/cv/`.
- Portal yang dipakai (JobStreet, Glints, Kalibrr). Default: JobStreet.
- Jumlah lamaran per sesi (default 10) dengan jeda 2 menit tiap apply (total ~20 menit untuk 10 lowongan).
- Hal yang dilarang: nama perusahaan/industri yang dihindari, tautan yang tidak boleh dicantumkan, nama perusahaan lama yang tidak boleh disebut di surat.

Buat juga `applied_history.json` kosong (`[]`) di folder yang sama bila belum ada.

## Langkah 2 - Siapkan browser (sekali saja)
Jalankan skrip peluncur browser:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup_browser.ps1
```
Skrip membuat profil browser khusus dan membuka Edge/Chrome dengan CDP port `9223`.
Untuk kontrol browser, semua harness (Claude Code, Gemini CLI, Cursor, OpenAI Codex, OpenCode, Hermes) dapat langsung menggunakan CLI mandiri Node.js bawaan tanpa dependensi npm tambahan:
```bash
node scripts/cdp.mjs open <url>
node scripts/cdp.mjs click <selector>
node scripts/cdp.mjs type <selector> "teks"
node scripts/cdp.mjs select <selector> "pilihan"
node scripts/cdp.mjs upload <selector> <path/ke/file>
node scripts/cdp.mjs eval "document.title"
```
Jika harness memiliki tool browser bawaan (seperti `browser_exec` di Hermes), URL CDP adalah `http://127.0.0.1:9223`. Jika gagal, tampilkan pesan error apa adanya dan minta pengguna menutup jendela browser lalu ulangi.

## Langkah 3 - Pengguna login sendiri
Katakan: "Jendela browser sudah terbuka. Silakan login ke JobStreet (dan portal lain yang dipakai) di jendela itu, lalu balas 'sudah'." Jangan menyentuh form login. Setelah "sudah", verifikasi sesi lewat CDP (`http://127.0.0.1:9223`): buka halaman profil, pastikan tidak ada tombol "Masuk". Jika belum login, ulangi instruksi.

## Langkah 4 - Unggah CV sebagai resumé default (sekali, atau saat CV berubah)
Via CDP buka `https://id.jobstreet.com/profile/me/resume?mode=edit`, centang `input#defaultResume`, upload ke `input[data-automation="resume-upload"]`, klik `button[data-automation="manage-resume-done"]`, verifikasi di `[data-automation="resume-section"]`. Jangan buat CV baru bila kata kunci lowongan sudah tercakup CV; versi baru hanya jika ada gap nyata dan pengguna setuju.

## Langkah 5 - Rutinitas harian
1. **Pastikan browser aktif**: `curl http://127.0.0.1:9223/json/version`; jika mati, jalankan ulang skrip Langkah 2.
2. **Kurasi**: cari di portal sesuai profil, kumpulkan N lowongan (kartu `article[data-automation="normalJob"]`, id dari `/job/\d+`). Buang yang sudah ada di `applied_history.json` (cocokkan id lowongan dan nama perusahaan+posisi). Utamakan yang mendukung Lamaran Cepat (Quick Apply); catat yang mengalihkan ke situs eksternal sebagai "eksternal".
3. **Cover letter** per lowongan ke `batches/batch_YYYYMMDD/` (.docx + .md), dari data profil saja. Generate .docx mandiri lewat script: `node scripts/docx.mjs batches/batch_YYYYMMDD/surat.md batches/batch_YYYYMMDD/surat.docx`. Default format: Calibri 12pt, tepat 1 baris kosong antara `Hal: ...` dan `Dengan hormat,`, pengalaman ditulis generik (tanpa nama perusahaan lama), margin 0.75", spasi 1.15, **tepat 1 halaman**.

## Langkah 6 - Persetujuan
Tampilkan tabel N lowongan (perusahaan, posisi, lokasi, gaji bila ada, tautan, alasan cocok) dan minta pengguna memilih mana yang disetujui. Hanya yang disetujui yang dikirim. Diam atau pertanyaan balik bukan persetujuan.

## Langkah 7 - Kirim bertahap (anti-ban)
- **Jeda pengiriman**: Berikan jeda tepat 2 menit (120 detik) antar lowongan (total ~20 menit untuk 10 lowongan selesai). Jangan submit bersamaan.
- Per lamaran: buka `https://id.jobstreet.com/id/job/{id}/apply`, jeda 3-8 dtk antar aksi, scroll halus sebelum klik, lampirkan surat di `input#coverLetter-fileFile`, lanjut lewat `Lanjut` -> `/role-requirements` -> `/profile` -> `/review` -> `Kirim lamaran`. Sukses jika muncul "Lamaranmu telah dikirim".
- Kuesioner: jawab dari `profile.json` (gaji, pendidikan, kewarganegaraan, pengalaman, kesiapan). Teknologi yang ada di profil = Ya; yang tidak ada = 0/Tidak. Jangan melebih-lebihkan.
- **Safe abort**: jika teks halaman memuat `suspended/ditangguhkan/dibatasi/blocked/access denied/unusual activity`, ada CAPTCHA/verifikasi berulang, atau HTTP 429/403: berhenti semua, jangan retry, beri tahu pengguna.
- Setelah selesai satu lowongan, tunggu jeda 2 menit sebelum memproses lowongan berikutnya sampai kuota batch hari itu selesai.

## Langkah 8 - Catat dan lapor
Tambah ke `applied_history.json`: id lowongan, perusahaan, posisi, tautan, tanggal, waktu kirim, status (`applied` / `external` / `failed`). Verifikasi di `https://id.jobstreet.com/id/my-activity/applied-jobs`. Lapor ke pengguna dengan ringkasan dan tautan; laporan berbahasa sama dengan pengguna.

## Pemecahan masalah (jelaskan dengan bahasa awam)
- Port tidak merespons: tutup semua jendela browser, jalankan ulang skrip setup.
- Minta login lagi: sesi habis, minta pengguna login ulang di jendela browser (Langkah 3).
- Cloudflare/CAPTCHA muncul sekali: minta pengguna menyelesaikannya manual, lalu lanjut. Berulang = safe abort.
