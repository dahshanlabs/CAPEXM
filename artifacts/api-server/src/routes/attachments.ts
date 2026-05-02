import { Router } from "express";
import { db } from "@workspace/db";
import { attachmentsTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  CreateAttachmentBody,
  ListAttachmentsQueryParams,
  DeleteAttachmentParams,
} from "@workspace/api-zod";
import multer from "multer";
import path from "path";
import fs from "fs";

const router = Router();

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type not allowed: ${file.mimetype}`));
    }
  },
});

function enrichAttachment(row: typeof attachmentsTable.$inferSelect & { uploadedByName?: string | null }) {
  return {
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    filename: row.filename,
    originalName: row.originalName,
    mimeType: row.mimeType,
    fileSize: row.fileSize,
    uploadedById: row.uploadedById,
    uploadedByName: (row as any).uploadedByName ?? null,
    filePath: row.filePath,
    hasFile: !!row.filePath,
    createdAt: row.createdAt,
  };
}

router.get("/attachments", async (req, res) => {
  const query = ListAttachmentsQueryParams.safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.issues });
  try {
    const rows = await db
      .select({
        id: attachmentsTable.id,
        entityType: attachmentsTable.entityType,
        entityId: attachmentsTable.entityId,
        filename: attachmentsTable.filename,
        originalName: attachmentsTable.originalName,
        mimeType: attachmentsTable.mimeType,
        fileSize: attachmentsTable.fileSize,
        uploadedById: attachmentsTable.uploadedById,
        uploadedByName: usersTable.name,
        filePath: attachmentsTable.filePath,
        createdAt: attachmentsTable.createdAt,
      })
      .from(attachmentsTable)
      .leftJoin(usersTable, eq(attachmentsTable.uploadedById, usersTable.id))
      .where(and(eq(attachmentsTable.entityType, query.data.entityType), eq(attachmentsTable.entityId, query.data.entityId)));
    res.json(rows.map(enrichAttachment));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// File upload endpoint
router.post("/attachments/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const entityType = req.body.entityType as string;
    const entityId = Number(req.body.entityId);
    const uploadedById = Number(req.body.uploadedById);

    if (!entityType || isNaN(entityId) || isNaN(uploadedById)) {
      // Clean up uploaded file
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: "entityType, entityId, and uploadedById are required" });
    }

    const [att] = await db.insert(attachmentsTable).values({
      entityType,
      entityId,
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      uploadedById,
      filePath: req.file.path,
    }).returning();

    const [uploader] = await db.select().from(usersTable).where(eq(usersTable.id, att.uploadedById));
    res.status(201).json(enrichAttachment({ ...att, uploadedByName: uploader?.name ?? null }));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// File download endpoint
router.get("/attachments/:id/file", async (req, res) => {
  const id = Number(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  try {
    const [att] = await db.select().from(attachmentsTable).where(eq(attachmentsTable.id, id));
    if (!att) return res.status(404).json({ error: "Attachment not found" });
    if (!att.filePath || !fs.existsSync(att.filePath)) {
      return res.status(404).json({ error: "File not found on disk" });
    }
    res.setHeader("Content-Disposition", `attachment; filename="${att.originalName}"`);
    if (att.mimeType) res.setHeader("Content-Type", att.mimeType);
    res.sendFile(att.filePath);
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/attachments", async (req, res) => {
  const body = CreateAttachmentBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues });
  try {
    const [att] = await db.insert(attachmentsTable).values(body.data).returning();
    const [uploader] = await db.select().from(usersTable).where(eq(usersTable.id, att.uploadedById));
    res.status(201).json(enrichAttachment({ ...att, uploadedByName: uploader?.name ?? null }));
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/attachments/:id", async (req, res) => {
  const params = DeleteAttachmentParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    const [att] = await db.select().from(attachmentsTable).where(eq(attachmentsTable.id, params.data.id));
    if (att?.filePath && fs.existsSync(att.filePath)) {
      try { fs.unlinkSync(att.filePath); } catch {}
    }
    await db.delete(attachmentsTable).where(eq(attachmentsTable.id, params.data.id));
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
