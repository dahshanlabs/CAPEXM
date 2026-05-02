import { Router } from "express";
import { db } from "@workspace/db";
import { attachmentsTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  CreateAttachmentBody,
  ListAttachmentsQueryParams,
  DeleteAttachmentParams,
} from "@workspace/api-zod";

const router = Router();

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
        createdAt: attachmentsTable.createdAt,
      })
      .from(attachmentsTable)
      .leftJoin(usersTable, eq(attachmentsTable.uploadedById, usersTable.id))
      .where(and(eq(attachmentsTable.entityType, query.data.entityType), eq(attachmentsTable.entityId, query.data.entityId)));
    res.json(rows);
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
    res.status(201).json({ ...att, uploadedByName: uploader?.name ?? null });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/attachments/:id", async (req, res) => {
  const params = DeleteAttachmentParams.safeParse({ id: Number(req.params.id) });
  if (!params.success) return res.status(400).json({ error: "Invalid id" });
  try {
    await db.delete(attachmentsTable).where(eq(attachmentsTable.id, params.data.id));
    res.json({ success: true, message: "Deleted" });
  } catch (err) {
    req.log.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
