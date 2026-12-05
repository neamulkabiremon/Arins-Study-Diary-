/**
 * Phase 3 — idempotent GridFS → S3 migration (no GridFS deletes).
 *
 *   MEDIA_BUCKET=… npm --prefix backend run media:migrate
 *
 * Requires: MONGODB_URI, MEDIA_BUCKET, AWS credentials.
 * Writes: backend/reports/media-migrate-*.json + media_migrations collection.
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  GridFSBucket,
  MongoClient,
  ObjectId,
  type Collection,
  type Document,
} from "mongodb";
import { buildMediaS3Key } from "../src/media/keys.js";
import { REPORTS_DIR, loadRepoEnv } from "./lib/load-env.js";

loadRepoEnv();

type Kind = "notebook" | "fulfillment" | "receipt";

type MigResult = {
  gridFsId: string;
  s3Key: string | null;
  sha256: string | null;
  bytes: number;
  status: "ok" | "skip" | "fail";
  reason?: string;
  orphan?: boolean;
};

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

function inferKind(
  meta: Record<string, unknown> | undefined,
  filename: string,
): Kind {
  const k = String(meta?.kind || "").toLowerCase();
  if (k === "fulfillment" || k === "receipt" || k === "notebook") return k;
  if (/fulfillment\//i.test(filename)) return "fulfillment";
  if (/receipts?\//i.test(filename)) return "receipt";
  return "notebook";
}

function inferPlanDate(
  meta: Record<string, unknown> | undefined,
  filename: string,
): string | undefined {
  const fromMeta = meta?.planDate;
  if (typeof fromMeta === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fromMeta)) {
    return fromMeta;
  }
  const m = filename.match(/notebooks\/(\d{4}-\d{2}-\d{2})\//);
  return m?.[1];
}

async function updateRefs(opts: {
  plans: Collection<Document>;
  claims: Collection<Document>;
  txs: Collection<Document>;
  mediaObjects: Collection<Document>;
  gridFsId: string;
  s3Key: string;
  sha256: string;
  bytes: number;
  kind: Kind;
  ownerId: string;
  planDate?: string;
  mimeType: string;
}) {
  const now = new Date();
  const oid = ObjectId.createFromHexString(opts.gridFsId);

  await opts.plans.updateMany(
    { photoFileId: opts.gridFsId },
    {
      $set: {
        photoStorage: "s3",
        photoS3Key: opts.s3Key,
        photoSha256: opts.sha256,
        updatedAt: now,
      },
    },
  );
  await opts.claims.updateMany(
    { fulfillPhotoId: opts.gridFsId },
    {
      $set: {
        fulfillPhotoStorage: "s3",
        fulfillPhotoS3Key: opts.s3Key,
        fulfillPhotoSha256: opts.sha256,
      },
    },
  );
  await opts.txs.updateMany(
    { receiptFileId: opts.gridFsId },
    {
      $set: {
        receiptStorage: "s3",
        receiptS3Key: opts.s3Key,
        receiptSha256: opts.sha256,
        updatedAt: now,
      },
    },
  );

  await opts.mediaObjects.updateOne(
    { _id: oid },
    {
      $set: {
        ownerId: opts.ownerId,
        kind: opts.kind,
        mimeType: opts.mimeType,
        s3Key: opts.s3Key,
        sha256: opts.sha256,
        bytes: opts.bytes,
        gridFsId: opts.gridFsId,
        storage: "s3",
        planDate: opts.planDate || null,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes("YOUR_DB_PASSWORD")) {
    throw new Error("Set MONGODB_URI in .env");
  }
  const bucketName =
    process.env.MEDIA_BUCKET || process.env.MEDIA_BUCKET_NAME || "";
  if (!bucketName) {
    throw new Error(
      "Set MEDIA_BUCKET (e.g. from stack output MediaBucketName)",
    );
  }
  const region =
    process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";
  const dbName = process.env.MONGODB_DB_NAME || "arins_study_diary";
  const batchSize = Math.max(1, Number(process.env.MIGRATE_BATCH || 20));
  const limit = Math.max(0, Number(process.env.MIGRATE_LIMIT || 0));
  const spotCheckN = Math.max(0, Number(process.env.MIGRATE_SPOTCHECK || 5));

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();
  const db = client.db(dbName);
  const grid = new GridFSBucket(db, { bucketName: "notebook_photos" });
  const s3 = new S3Client({ region });
  const migrations = db.collection("media_migrations");
  const mediaObjects = db.collection("media_objects");
  const plans = db.collection("daily_plans");
  const claims = db.collection("reward_claims");
  const txs = db.collection("money_transactions");

  await migrations.createIndexes([
    { key: { gridFsId: 1 }, unique: true },
    { key: { at: -1 } },
  ]);

  const files = await db
    .collection("notebook_photos.files")
    .find({})
    .project({ filename: 1, length: 1, metadata: 1, uploadDate: 1 })
    .toArray();

  const work = limit > 0 ? files.slice(0, limit) : files;
  console.log(
    `Migrating ${work.length}/${files.length} GridFS files → s3://${bucketName} (batch=${batchSize})`,
  );

  const results: MigResult[] = [];
  let ok = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < work.length; i += batchSize) {
    const chunk = work.slice(i, i + batchSize);
    for (const file of chunk) {
      const gridFsId = String(file._id);
      const meta = (file.metadata || {}) as Record<string, unknown>;
      const filename = String(file.filename || "");
      const kind = inferKind(meta, filename);
      const ownerId = String(meta.ownerId || "unknown");
      const planDate = inferPlanDate(meta, filename);
      const mimeType = String(
        meta.mimeType || meta.contentType || "image/jpeg",
      );
      const s3Key = buildMediaS3Key({
        kind,
        ownerId,
        fileId: gridFsId,
        mimeType,
        planDate,
      });

      const refCount =
        (await plans.countDocuments({ photoFileId: gridFsId })) +
        (await claims.countDocuments({ fulfillPhotoId: gridFsId })) +
        (await txs.countDocuments({ receiptFileId: gridFsId }));
      const orphan = refCount === 0;

      try {
        try {
          const head = await s3.send(
            new HeadObjectCommand({ Bucket: bucketName, Key: s3Key }),
          );
          const existingSha = head.Metadata?.sha256;
          const prior = await migrations.findOne({ gridFsId, status: "ok" });
          if (existingSha && prior?.sha256 && existingSha === prior.sha256) {
            await updateRefs({
              plans,
              claims,
              txs,
              mediaObjects,
              gridFsId,
              s3Key,
              sha256: existingSha,
              bytes: Number(file.length) || 0,
              kind,
              ownerId,
              planDate,
              mimeType,
            });
            skipped += 1;
            results.push({
              gridFsId,
              s3Key,
              sha256: existingSha,
              bytes: Number(file.length) || 0,
              status: "skip",
              reason: "already migrated (sha match)",
              orphan,
            });
            continue;
          }
        } catch {
          /* not in S3 yet */
        }

        const buf = await streamToBuffer(grid, file._id as ObjectId);
        const sha256 = sha256Hex(buf);
        const bytes = buf.length;

        try {
          const head = await s3.send(
            new HeadObjectCommand({ Bucket: bucketName, Key: s3Key }),
          );
          if (head.Metadata?.sha256 === sha256) {
            await updateRefs({
              plans,
              claims,
              txs,
              mediaObjects,
              gridFsId,
              s3Key,
              sha256,
              bytes,
              kind,
              ownerId,
              planDate,
              mimeType,
            });
            await migrations.updateOne(
              { gridFsId },
              {
                $set: {
                  gridFsId,
                  s3Key,
                  sha256,
                  bytes,
                  status: "ok",
                  orphan,
                  at: new Date(),
                  reason: "s3 existed; refs refreshed",
                },
              },
              { upsert: true },
            );
            skipped += 1;
            results.push({
              gridFsId,
              s3Key,
              sha256,
              bytes,
              status: "skip",
              reason: "s3 existed sha match; refs refreshed",
              orphan,
            });
            continue;
          }
        } catch {
          /* put fresh */
        }

        await s3.send(
          new PutObjectCommand({
            Bucket: bucketName,
            Key: s3Key,
            Body: buf,
            ContentType: mimeType,
            Metadata: {
              ownerId: ownerId.replace(/[^\x20-\x7E]/g, "_").slice(0, 200),
              kind,
              mimeType,
              gridFsId,
              fileId: gridFsId,
              sha256,
              planDate: planDate || "",
              orphan: orphan ? "1" : "0",
            },
            CacheControl: "private, max-age=31536000, immutable",
          }),
        );

        await updateRefs({
          plans,
          claims,
          txs,
          mediaObjects,
          gridFsId,
          s3Key,
          sha256,
          bytes,
          kind,
          ownerId,
          planDate,
          mimeType,
        });

        await migrations.updateOne(
          { gridFsId },
          {
            $set: {
              gridFsId,
              s3Key,
              sha256,
              bytes,
              status: "ok",
              orphan,
              kind,
              ownerId,
              at: new Date(),
            },
          },
          { upsert: true },
        );

        ok += 1;
        results.push({
          gridFsId,
          s3Key,
          sha256,
          bytes,
          status: "ok",
          orphan,
        });
        console.log(`  ok ${gridFsId} → ${s3Key}${orphan ? " (orphan)" : ""}`);
      } catch (err) {
        failed += 1;
        const reason = err instanceof Error ? err.message : String(err);
        await migrations.updateOne(
          { gridFsId },
          {
            $set: {
              gridFsId,
              s3Key,
              sha256: null,
              bytes: Number(file.length) || 0,
              status: "fail",
              reason,
              orphan,
              at: new Date(),
            },
          },
          { upsert: true },
        );
        results.push({
          gridFsId,
          s3Key,
          sha256: null,
          bytes: Number(file.length) || 0,
          status: "fail",
          reason,
          orphan,
        });
        console.error(`  FAIL ${gridFsId}: ${reason}`);
      }
    }
    console.log(
      `  … batch ${Math.min(i + batchSize, work.length)}/${work.length}`,
    );
  }

  // Verification
  const planRefs = await plans
    .find({ photoFileId: { $exists: true, $nin: [null, ""] } })
    .project({ photoFileId: 1, photoS3Key: 1, photoStorage: 1, ownerId: 1 })
    .toArray();

  const plansMissingS3: Array<{
    photoFileId: string;
    hasS3Key: boolean;
    s3Exists: boolean | null;
  }> = [];

  for (const p of planRefs) {
    const id = String(p.photoFileId);
    const key = p.photoS3Key ? String(p.photoS3Key) : null;
    let s3Exists: boolean | null = null;
    if (key) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));
        s3Exists = true;
      } catch {
        s3Exists = false;
      }
    }
    if (!key || s3Exists === false) {
      plansMissingS3.push({
        photoFileId: id,
        hasS3Key: Boolean(key),
        s3Exists,
      });
    }
  }

  const okOrSkip = results.filter(
    (r) => r.status === "ok" || r.status === "skip",
  );
  const spotPool = okOrSkip.filter((r) => r.s3Key && !r.orphan);
  const spot: Array<{ gridFsId: string; s3Key: string; headOk: boolean }> = [];
  const used = new Set<string>();
  while (spot.length < Math.min(spotCheckN, spotPool.length)) {
    const pick = spotPool[Math.floor(Math.random() * spotPool.length)];
    if (!pick.s3Key || used.has(pick.gridFsId)) continue;
    used.add(pick.gridFsId);
    let headOk = false;
    try {
      await s3.send(
        new HeadObjectCommand({ Bucket: bucketName, Key: pick.s3Key }),
      );
      headOk = true;
    } catch {
      headOk = false;
    }
    spot.push({ gridFsId: pick.gridFsId, s3Key: pick.s3Key, headOk });
  }

  const migrationOkCount = await migrations.countDocuments({ status: "ok" });
  const report = {
    generatedAt: new Date().toISOString(),
    bucket: bucketName,
    region,
    database: dbName,
    summary: {
      gridFsTotal: files.length,
      attempted: work.length,
      migratedOk: ok,
      skipped,
      failed,
      mediaMigrationsOkTotal: migrationOkCount,
      plansWithPhoto: planRefs.length,
      plansMissingS3OrObject: plansMissingS3.length,
      readyForPhase4: failed === 0 && plansMissingS3.length === 0,
    },
    plansMissingS3,
    spotCheck: spot,
    results,
  };

  await mkdir(REPORTS_DIR, { recursive: true });
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z")
    .replace("T", "-");
  const stamped = path.join(REPORTS_DIR, `media-migrate-${stamp}.json`);
  const latest = path.join(REPORTS_DIR, "media-migrate-latest.json");
  const json = JSON.stringify(report, null, 2);
  await writeFile(stamped, json, "utf8");
  await writeFile(latest, json, "utf8");

  console.log("\n=== Migration summary ===");
  console.log(`ok=${ok} skip=${skipped} fail=${failed}`);
  console.log(`plans missing S3: ${plansMissingS3.length}`);
  console.log(`readyForPhase4: ${report.summary.readyForPhase4}`);
  console.log(`Report: ${stamped}`);

  await client.close();
  if (failed > 0 || plansMissingS3.length > 0) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
