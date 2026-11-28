/**
 * Penerima gambar Photobooth Apresiasi FKK 2026 → Google Drive.
 *
 * Pasang sekali sahaja, guna akaun Google pemilik folder (lihat README.md):
 *  1. Tukar FOLDER_ID di bawah kepada ID folder Drive anda.
 *  2. Deploy → New deployment → Web app
 *       Execute as:      Me
 *       Who has access:  Anyone
 *  3. Salin URL Web app (.../exec) ke config.js → UPLOAD_URL.
 *
 * Tetamu tidak perlu log masuk. Skrip ini hanya boleh MENAMBAH fail .jpg
 * ke dalam folder ini; ia tidak boleh membaca atau memadam apa-apa.
 */
const FOLDER_ID = "TAMPAL_ID_FOLDER_DI_SINI";
const MAX_BYTES = 15 * 1024 * 1024;

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const bytes = Utilities.base64Decode(body.data || "");
    if (!bytes.length || bytes.length > MAX_BYTES) throw new Error("Saiz fail tidak sah");
    if ((bytes[0] & 0xff) !== 0xff || (bytes[1] & 0xff) !== 0xd8) throw new Error("Bukan fail JPEG");

    let name = String(body.filename || "photo.jpg").replace(/[^\w.\-]/g, "_").slice(0, 120);
    if (!/\.jpe?g$/i.test(name)) name += ".jpg";

    const file = DriveApp.getFolderById(FOLDER_ID).createFile(Utilities.newBlob(bytes, "image/jpeg", name));
    return json({ ok: true, id: file.getId(), name: name });
  } catch (err) {
    return json({ ok: false, error: String((err && err.message) || err) });
  }
}

function doGet() {
  return json({ ok: true, message: "Photobooth Apresiasi FKK 2026 aktif" });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
