/**
 * Phase 5 prep — cold dump of GridFS into S3 prefix archive/gridfs-…/
 * Does NOT delete GridFS. Idempotent by sha256 metadata on archive keys.
 *
 *   MEDIA_BUCKET=… npm --prefix backend run media:archive-gridfs
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { GridFSBucket, MongoClient, ObjectId } from "mongodb";
import { REPORTS_DIR, loadRepoEnv } from "./lib/load-env.js";

loadRepoEnv();

function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

async function streamToBuffer(
  bucket: GridFSBucket,
  id: ObjectId,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    bucket
      .openDownloadStream(id)
      .on("data", (c: Buffer) => chunks.push(c))
      .on("error", reject)
      .on("end", () => resolve());
  });
  return Buffer.concat(chunks);
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Set MONGODB_URI");
  const bucketName = process.env.MEDIA_BUCKET || "";
  if (!bucketName) throw new Error("Set MEDIA_BUCKET");
  const region =
    process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
  const dbName = process.env.MONGODB_DB_NAME || "arins_study_diary";
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix =
    process.env.GRIDFS_ARCHIVE_PREFIX || `archive/gridfs-${stamp}`;

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();
  const db = client.db(dbName);
  const grid = new GridFSBucket(db, { bucketName: "notebook_photos" });
  const s3 = new S3Client({ region });

  const files = await db
    .collection("notebook_photos.files")
    .find({})
    .project({ filename: 1, length: 1, metadata: 1 })
    .toArray();

  let ok = 0;
  let skipped = 0;
  let failed = 0;
  const rows: Array<Record<string, unknown>> = [];

  console.log(
    `Archiving ${files.length} GridFS files → s3://${bucketName}/${prefix}/`,
  );

  for (const file of files) {
    const id = String(file._id);
    const key = `${prefix}/${id}.bin`;
    try {
      const buf = await streamToBuffer(grid, file._id as ObjectId);
      const sha256 = sha256Hex(buf);
      try {
        const head = await s3.send(
          new HeadObjectCommand({ Bucket: bucketName, Key: key }),
        );
        if (head.Metadata?.sha256 === sha256) {
          skipped += 1;
          rows.push({ id, key, status: "skip", sha256 });
          continue;
        }
      } catch {
        /* put */
      }
      const mime = String(
        (file.metadata as { mimeType?: string } | undefined)?.mimeType ||
          "application/octet-stream",
      );
      await s3.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: key,
          Body: buf,
          ContentType: mime,
          Metadata: {
            gridFsId: id,
            sha256,
            filename: String(file.filename || "")
              .replace(/[^\x20-\x7E]/g, "_")
              .slice(0, 200),
          },
          StorageClass: "STANDARD_IA",
        }),
      );
      // sidecar meta json
      await s3.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: `${prefix}/${id}.json`,
          Body: JSON.stringify(
            {
              gridFsId: id,
              filename: file.filename,
              length: file.length,
              metadata: file.metadata,
              sha256,
              archivedAt: new Date().toISOString(),
            },
            null,
            2,
          ),
          ContentType: "application/json",
          StorageClass: "STANDARD_IA",
        }),
      );
      ok += 1;
      rows.push({ id, key, status: "ok", sha256, bytes: buf.length });
      console.log(`  archived ${id}`);
    } catch (err) {
      failed += 1;
      const reason = err instanceof Error ? err.message : String(err);
      rows.push({ id, key, status: "fail", reason });
      console.error(`  FAIL ${id}: ${reason}`);
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    bucket: bucketName,
    prefix,
    summary: { total: files.length, ok, skipped, failed },
    rows,
    note: "GridFS NOT deleted. Keep PHOTO_STORAGE fallback until soak ends.",
  };

  await mkdir(REPORTS_DIR, { recursive: true });
  const out = path.join(REPORTS_DIR, "media-archive-gridfs-latest.json");
  await writeFile(out, JSON.stringify(report, null, 2), "utf8");
  console.log(`\nArchive summary ok=${ok} skip=${skipped} fail=${failed}`);
  console.log(`Report: ${out}`);
  await client.close();
  if (failed > 0) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
