/**
 * Phase 0 — read-only GridFS / photo-ref inventory (no writes).
 *
 * Usage (repo root or backend):
 *   npx tsx backend/scripts/media-inventory.ts
 *   npm --prefix backend run media:inventory
 *
 * Writes: backend/reports/media-inventory-YYYYMMDD-HHmmss.json
 *          backend/reports/media-inventory-latest.json
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient, ObjectId, GridFSBucket } from "mongodb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = path.resolve(__dirname, "..");
const ROOT = path.resolve(BACKEND, "..");
const REPORTS = path.join(BACKEND, "reports");

function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = trimmed.indexOf("=");
    if (i < 0) continue;
    const key = trimmed.slice(0, i).trim();
    let val = trimmed.slice(i + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile(path.join(ROOT, ".env"));
loadEnvFile(path.join(ROOT, ".env.local"));

type BrokenRef = {
  collection: string;
  field: string;
  id: string;
  ownerId?: string | null;
  extra?: Record<string, unknown>;
};

type OrphanFile = {
  fileId: string;
  filename: string;
  length: number;
  ownerId?: string | null;
  kind?: string | null;
  uploadDate?: string | null;
};

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes("YOUR_DB_PASSWORD")) {
    throw new Error("Set MONGODB_URI in .env (Atlas URI).");
  }
  const dbName = process.env.MONGODB_DB_NAME || "arins_study_diary";
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 12_000,
  });
  await client.connect();
  const db = client.db(dbName);
  const bucket = new GridFSBucket(db, { bucketName: "notebook_photos" });

  const files = await db
    .collection("notebook_photos.files")
    .find({})
    .project({
      filename: 1,
      length: 1,
      uploadDate: 1,
      metadata: 1,
    })
    .toArray();

  const fileIds = new Set(files.map((f) => String(f._id)));
  let totalBytes = 0;
  for (const f of files) totalBytes += Number(f.length) || 0;

  const referenced = new Map<
    string,
    Array<{ collection: string; field: string; ownerId?: string | null }>
  >();

  function track(
    id: unknown,
    collection: string,
    field: string,
    ownerId?: string | null,
  ) {
    if (id == null || id === "") return;
    const key = String(id);
    const list = referenced.get(key) || [];
    list.push({ collection, field, ownerId: ownerId ?? null });
    referenced.set(key, list);
  }

  const plans = await db
    .collection("daily_plans")
    .find({ photoFileId: { $exists: true, $nin: [null, ""] } })
    .project({ photoFileId: 1, ownerId: 1, planDate: 1 })
    .toArray();
  for (const p of plans) {
    track(p.photoFileId, "daily_plans", "photoFileId", p.ownerId);
  }

  const claims = await db
    .collection("reward_claims")
    .find({ fulfillPhotoId: { $exists: true, $nin: [null, ""] } })
    .project({ fulfillPhotoId: 1, ownerId: 1, userId: 1 })
    .toArray();
  for (const c of claims) {
    track(
      c.fulfillPhotoId,
      "reward_claims",
      "fulfillPhotoId",
      (c.ownerId || c.userId) as string | undefined,
    );
  }

  const txs = await db
    .collection("money_transactions")
    .find({ receiptFileId: { $exists: true, $nin: [null, ""] } })
    .project({ receiptFileId: 1, createdBy: 1, person: 1 })
    .toArray();
  for (const t of txs) {
    track(
      t.receiptFileId,
      "money_transactions",
      "receiptFileId",
      t.createdBy as string | undefined,
    );
  }

  const brokenRefs: BrokenRef[] = [];
  for (const [id, refs] of referenced) {
    if (fileIds.has(id)) continue;
    // Invalid ObjectId shape still counts as broken
    let validOid = true;
    try {
      // eslint-disable-next-line no-new
      new ObjectId(id);
    } catch {
      validOid = false;
    }
    for (const r of refs) {
      brokenRefs.push({
        collection: r.collection,
        field: r.field,
        id,
        ownerId: r.ownerId,
        extra: { validObjectId: validOid },
      });
    }
  }

  const orphans: OrphanFile[] = [];
  for (const f of files) {
    const id = String(f._id);
    if (referenced.has(id)) continue;
    orphans.push({
      fileId: id,
      filename: String(f.filename || ""),
      length: Number(f.length) || 0,
      ownerId: (f.metadata as { ownerId?: string } | undefined)?.ownerId ?? null,
      kind: (f.metadata as { kind?: string } | undefined)?.kind ?? null,
      uploadDate: f.uploadDate
        ? new Date(f.uploadDate as Date).toISOString()
        : null,
    });
  }

  // Touch bucket to confirm GridFS readable (no data pulled beyond list)
  const sample = files[0];
  let sampleReadable: boolean | null = null;
  if (sample) {
    try {
      await new Promise<void>((resolve, reject) => {
        const stream = bucket.openDownloadStream(sample._id as ObjectId);
        stream.on("data", () => {
          /* drain one chunk then destroy */
          stream.destroy();
          resolve();
        });
        stream.on("error", reject);
        stream.on("end", () => resolve());
      });
      sampleReadable = true;
    } catch {
      sampleReadable = false;
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    database: dbName,
    bucket: "notebook_photos",
    summary: {
      gridFsFileCount: files.length,
      totalBytes,
      totalBytesMb: Math.round((totalBytes / (1024 * 1024)) * 100) / 100,
      uniqueReferencedIds: referenced.size,
      brokenRefCount: brokenRefs.length,
      orphanFileCount: orphans.length,
      sampleReadable,
    },
    refs: {
      daily_plans_with_photo: plans.length,
      reward_claims_with_fulfill_photo: claims.length,
      money_transactions_with_receipt: txs.length,
    },
    brokenRefs,
    orphans,
    /** Fingerprint so re-runs can detect inventory drift without dumping ids */
    inventoryFingerprint: createHash("sha256")
      .update(
        [...fileIds].sort().join(",") +
          `|${totalBytes}|${brokenRefs.length}|${orphans.length}`,
      )
      .digest("hex")
      .slice(0, 16),
    nextSteps:
      brokenRefs.length > 0
        ? "Fix broken refs (clear or restore files) before Phase 3 migrate."
        : "Inventory clean enough for Phase 1–2; keep GridFS until migrate verify.",
  };

  await mkdir(REPORTS, { recursive: true });
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z")
    .replace("T", "-");
  const stamped = path.join(REPORTS, `media-inventory-${stamp}.json`);
  const latest = path.join(REPORTS, "media-inventory-latest.json");
  const json = JSON.stringify(report, null, 2);
  await writeFile(stamped, json, "utf8");
  await writeFile(latest, json, "utf8");

  console.log("=== Media inventory (read-only) ===");
  console.log(`DB:              ${dbName}`);
  console.log(`GridFS files:    ${report.summary.gridFsFileCount}`);
  console.log(`Total bytes:     ${report.summary.totalBytes} (${report.summary.totalBytesMb} MB)`);
  console.log(`Referenced ids:  ${report.summary.uniqueReferencedIds}`);
  console.log(`Broken refs:     ${report.summary.brokenRefCount}`);
  console.log(`Orphan files:    ${report.summary.orphanFileCount}`);
  console.log(`Sample readable: ${sampleReadable}`);
  console.log(`Report:          ${stamped}`);
  console.log(`Latest:          ${latest}`);
  if (brokenRefs.length) {
    console.log("\nBroken refs (first 20):");
    for (const b of brokenRefs.slice(0, 20)) {
      console.log(`  - ${b.collection}.${b.field}=${b.id}`);
    }
  }

  await client.close();
  if (brokenRefs.length > 0) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
