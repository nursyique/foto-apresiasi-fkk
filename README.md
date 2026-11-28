# Photobooth Majlis Apresiasi Fakulti Kejuruteraan Kimia 2026

Web app photobooth yang dibuka terus dalam pelayar (iPhone, Android, laptop). Tetamu tak perlu login atau install apa-apa.

- Kamera live dengan bingkai majlis di atasnya, kira detik 3 saat, tukar kamera depan/belakang, slider zum
- Boleh guna gambar dari **Galeri**
- **Muat Turun** / **Simpan ke Foto** (iPhone) / **Kongsi**
- **Auto upload ke Google Drive**. Kalau tiada internet, gambar disimpan dalam telefon dan dihantar bila talian pulih
- **Kod QR tetamu** dalam app (butang *Kod QR*), boleh dicetak jadi poster A4
- Boleh dipasang sebagai app (PWA) dan berfungsi offline selepas dibuka sekali

---

## Langkah 1: Sambung ke Google Drive (sekali sahaja)

1. Log masuk akaun Google yang akan simpan gambar. Buat satu folder dalam Drive, contohnya `Photobooth Apresiasi FKK 2026`.
2. Buka folder tu. Salin **ID folder** dari URL:
   `https://drive.google.com/drive/folders/`**`1AbC...xyz`** ← bahagian ni
3. Buka <https://script.google.com>, kemudian **New project**.
4. Padam kod asal, tampal isi [`google-apps-script/Code.gs`](google-apps-script/Code.gs), dan tukar `TAMPAL_ID_FOLDER_DI_SINI` kepada ID folder tadi. Tekan **Save**.
5. **Deploy → New deployment** → ⚙️ **Web app**
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
6. **Deploy → Authorize access** → pilih akaun → *Advanced* → *Go to project (unsafe)* → **Allow**.
7. Salin **Web app URL** (hujungnya `/exec`) dan tampal dalam [`config.js`](config.js):
   ```js
   UPLOAD_URL: "https://script.google.com/macros/s/XXXXXXXX/exec",
   ```

> Untuk semak: buka URL `/exec` dalam pelayar. Patut keluar `{"ok":true,...}`.
> Kalau ubah `Code.gs` kemudian, guna **Deploy → Manage deployments → Edit → New version** supaya URL tak berubah.

## Langkah 2: Terbitkan app (GitHub Pages, percuma)

1. Upload semua fail dalam folder ini ke repo GitHub.
2. Repo → **Settings → Pages** → *Source*: **Deploy from a branch** → branch `main`, folder **/ (root)** → **Save**.
3. Lebih kurang seminit kemudian link akan keluar, contohnya `https://NAMAANDA.github.io/NAMA-REPO/`.

Kamera hanya berfungsi melalui **HTTPS**, dan GitHub Pages memang guna HTTPS.

## Langkah 3: Kod QR untuk tetamu

Buka app → **Kod QR** → **Cetak**. QR tu automatik menghala ke link app. Letak poster tu di meja atau booth.

## Pasang sebagai app

| Peranti | Cara |
|---|---|
| Android (Chrome) | Butang **Pasang Aplikasi**, atau menu ⋮ → *Install app* |
| iPhone/iPad (Safari) | **Kongsi** → *Add to Home Screen* |
| Windows (Edge/Chrome) | Butang **Pasang Aplikasi**, atau ikon ⊕ di bar alamat |

---

## Tukar bingkai

Ganti `assets/frame-portrait.png` dengan PNG baru yang **sama saiz (1125×2000)** dan bahagian tengahnya transparent, kemudian naikkan `CACHE` dalam `sw.js` (contoh `v2`). Kalau saiz atau kedudukan tingkap berubah, kemas kini `FRAME` di atas `app.js`.

## Struktur fail

```
index.html / style.css     Skrin app
app.js                     Kamera, gabung bingkai, muat turun, upload, kod QR
config.js                  ← tetapan (UPLOAD_URL dll.)
sw.js, manifest.webmanifest   Offline + boleh dipasang
assets/frame-portrait.png  Bingkai (tengah transparent)
assets/icons/              Ikon app
vendor/qrcode.js           Penjana kod QR (qrcode-generator, MIT)
google-apps-script/Code.gs Terima gambar → Google Drive
```
