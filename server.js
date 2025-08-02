import dotenv from "dotenv";
dotenv.config();
import express from "express";
import multer from "multer";
import cors from "cors";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { createClient } from "@supabase/supabase-js";

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3001;

// Supabase config
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const bucket = process.env.SUPABASE_BUCKET;

// Multer setup (memory storage)
const storage = multer.memoryStorage();
const upload = multer({ storage });

// Route: Upload dari user
app.post("/upload", upload.fields([
  { name: "document", maxCount: 1 },
  { name: "bukti", maxCount: 1 }
]), async (req, res) => {
  const { nama, nomor } = req.body;
  const docFile = req.files["document"]?.[0];
  const buktiFile = req.files["bukti"]?.[0];

  if (!docFile || !buktiFile) {
    return res.status(400).json({ message: "File tidak lengkap" });
  }

  try {
    const docPath = `doc/${uuidv4()}${path.extname(docFile.originalname)}`;
    const buktiPath = `bukti/${uuidv4()}${path.extname(buktiFile.originalname)}`;

    const { error: docErr } = await supabase.storage.from(bucket).upload(docPath, docFile.buffer, {
      contentType: docFile.mimetype
    });
    if (docErr) throw docErr;

    const { error: buktiErr } = await supabase.storage.from(bucket).upload(buktiPath, buktiFile.buffer, {
      contentType: buktiFile.mimetype
    });
    if (buktiErr) throw buktiErr;

    const docURL = supabase.storage.from(bucket).getPublicUrl(docPath).data.publicUrl;
    const buktiURL = supabase.storage.from(bucket).getPublicUrl(buktiPath).data.publicUrl;

    const { error: dbErr } = await supabase.from("uploads").insert([
      { nama, nomor, doc_url: docURL, bukti_url: buktiURL }
    ]);
    if (dbErr) throw dbErr;

    return res.json({ success: true, message: "Upload berhasil" });
  } catch (err) {
    console.error("Upload error:", err);
    return res.status(500).json({ message: "Gagal upload", error: err.message });
  }
});

// Route: Dashboard Admin
app.get("/admin/uploads", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("uploads")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const rows = data.map(item => `
      <tr>
        <td>${item.created_at || "-"}</td>
        <td>${item.nama || "-"}</td>
        <td>${item.nomor || "-"}</td>
        <td><a href="${item.doc_url}" target="_blank">Lihat Dokumen</a></td>
        <td><a href="${item.bukti_url}" target="_blank">Lihat Bukti</a></td>
      </tr>
    `).join("");

    const html = `
      <html>
        <head>
          <title>Dashboard Admin</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 10px; border: 1px solid #ccc; }
            th { background-color: #f2f2f2; }
          </style>
        </head>
        <body>
          <h2>📋 Dashboard Admin</h2>
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Nama</th>
                <th>Nomor WA</th>
                <th>Dokumen</th>
                <th>Bukti TF</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </body>
      </html>
    `;

    res.send(html);
  } catch (err) {
    console.error("Dashboard error:", err);
    res.status(500).send("Gagal memuat dashboard admin");
  }
});

app.listen(PORT, () => {
  console.log(`✅ Backend running on http://localhost:${PORT}`);
});
