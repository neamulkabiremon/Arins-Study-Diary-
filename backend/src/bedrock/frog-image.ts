import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { deflateSync } from "zlib";

function imageModelId() {
  // Active text-guided image model on this account (Ultra/Core are Legacy-locked).
  return (
    process.env.BEDROCK_IMAGE_MODEL_ID ||
    "us.stability.stable-image-control-sketch-v1:0"
  );
}

function imageRegion() {
  // Cross-region profile works from the Lambda home region.
  return process.env.BEDROCK_IMAGE_REGION || process.env.AWS_REGION || "us-east-1";
}

export type FrogImageResult = {
  base64: string;
  mimeType: "image/png" | "image/jpeg";
  modelId: string;
};

/** Prefer JPEG — much smaller in chat history / API payloads than PNG. */
function outputFormat(): "jpeg" | "png" {
  const v = (process.env.BEDROCK_IMAGE_OUTPUT || "jpeg").toLowerCase();
  return v === "png" ? "png" : "jpeg";
}

/** Minimal RGB PNG (no deps) used as a soft Control Sketch canvas. */
function solidPngBase64(
  width: number,
  height: number,
  rgb: [number, number, number] = [210, 230, 245],
): string {
  const [r, g, b] = rgb;
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) {
    const i = 1 + x * 3;
    row[i] = r;
    row[i + 1] = g;
    row[i + 2] = b;
  }
  const raw = Buffer.concat(Array.from({ length: height }, () => Buffer.from(row)));
  const compressed = deflateSync(raw);

  function chunk(type: string, data: Buffer) {
    const typeBuf = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.concat([typeBuf, data]);
    // CRC32
    let c = ~0;
    for (let i = 0; i < crcBuf.length; i++) {
      c ^= crcBuf[i]!;
      for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    }
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE((~c) >>> 0, 0);
    return Buffer.concat([len, typeBuf, data, crc]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return png.toString("base64");
}

/**
 * Text → image via Bedrock Stability Control Sketch (ACTIVE on this account).
 * Uses a soft blank canvas + low control strength so the prompt drives the result.
 * No external API keys.
 */
export async function generateFrogImage(opts: {
  prompt: string;
  aspectRatio?: string;
}): Promise<FrogImageResult> {
  const prompt = opts.prompt.trim().slice(0, 4000);
  if (!prompt) throw new Error("Image prompt is empty");

  const modelId = imageModelId();
  const client = new BedrockRuntimeClient({ region: imageRegion() });
  // Soft sky-ish canvas; low strength ⇒ mostly free generation from text.
  // 512 keeps Control Sketch faster and responses smaller for API Gateway.
  const seed = solidPngBase64(512, 512, [200, 225, 240]);
  const controlStrength = Number(process.env.BEDROCK_IMAGE_CONTROL_STRENGTH || "0.22");
  const format = outputFormat();

  try {
    const response = await client.send(
      new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          prompt,
          image: seed,
          control_strength: Math.min(1, Math.max(0.05, controlStrength)),
          output_format: format,
        }),
      }),
    );
    const raw = new TextDecoder().decode(response.body);
    const parsed = JSON.parse(raw) as {
      images?: string[];
      finish_reasons?: Array<string | null>;
    };
    const reason = parsed.finish_reasons?.[0];
    if (reason) throw new Error(`Image generation filtered: ${reason}`);
    const base64 = parsed.images?.[0];
    if (!base64?.trim()) throw new Error("Image model returned no image");
    return {
      base64: base64.trim(),
      mimeType: format === "png" ? "image/png" : "image/jpeg",
      modelId,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/AccessDenied|not authorized|ResourceNotFound|Legacy|end of its life/i.test(msg)) {
      throw new Error(
        "Bedrock image model unavailable. Enable Stability AI “Stable Image Control Sketch” in Bedrock Model access (us-east-1), then retry.",
      );
    }
    throw err instanceof Error ? err : new Error(msg);
  }
}
