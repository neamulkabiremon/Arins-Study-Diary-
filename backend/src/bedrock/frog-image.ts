import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

function imageModelId() {
  return (
    process.env.BEDROCK_IMAGE_MODEL_ID ||
    "stability.stable-image-ultra-v1:1"
  );
}

/** Ultra/Core are Oregon-only on this account — Lambda stays in us-east-1. */
function imageRegion() {
  return process.env.BEDROCK_IMAGE_REGION || "us-west-2";
}

export type FrogImageResult = {
  base64: string;
  mimeType: "image/png" | "image/jpeg";
  modelId: string;
};

async function generateViaBedrock(opts: {
  prompt: string;
  aspectRatio?: string;
}): Promise<FrogImageResult> {
  const modelId = imageModelId();
  const client = new BedrockRuntimeClient({ region: imageRegion() });
  const response = await client.send(
    new InvokeModelCommand({
      modelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        prompt: opts.prompt,
        mode: "text-to-image",
        aspect_ratio: opts.aspectRatio || "1:1",
        output_format: "png",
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
  return { base64: base64.trim(), mimeType: "image/png", modelId };
}

/**
 * Direct Stability platform API — works when Bedrock marks Ultra/Core as Legacy
 * for accounts that haven't used them recently.
 * Set STABILITY_API_KEY from https://platform.stability.ai/account/keys
 */
async function generateViaStabilityApi(opts: {
  prompt: string;
  aspectRatio?: string;
}): Promise<FrogImageResult> {
  const key = (process.env.STABILITY_API_KEY || "").trim();
  if (!key) {
    throw new Error("STABILITY_API_KEY is not set");
  }

  const form = new FormData();
  form.set("prompt", opts.prompt);
  form.set("output_format", "png");
  form.set("aspect_ratio", opts.aspectRatio || "1:1");

  // Prefer Ultra; fall back to core endpoint if ultra 404s
  const endpoints = [
    "https://api.stability.ai/v2beta/stable-image/generate/ultra",
    "https://api.stability.ai/v2beta/stable-image/generate/core",
  ];

  let lastErr = "Stability API failed";
  for (const url of endpoints) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "image/*",
      },
      body: form,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      lastErr = `Stability API ${res.status}: ${text.slice(0, 240) || res.statusText}`;
      if (res.status === 404 || res.status === 402) continue;
      throw new Error(lastErr);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) throw new Error("Stability API returned empty image");
    return {
      base64: buf.toString("base64"),
      mimeType: "image/png",
      modelId: url.includes("/ultra")
        ? "stability-api:ultra"
        : "stability-api:core",
    };
  }
  throw new Error(lastErr);
}

/**
 * Text-to-image: try Bedrock (us-west-2), then Stability API key fallback.
 */
export async function generateFrogImage(opts: {
  prompt: string;
  aspectRatio?: string;
}): Promise<FrogImageResult> {
  const prompt = opts.prompt.trim().slice(0, 4000);
  if (!prompt) throw new Error("Image prompt is empty");

  let bedrockErr: unknown;
  try {
    return await generateViaBedrock({
      prompt,
      aspectRatio: opts.aspectRatio,
    });
  } catch (err) {
    bedrockErr = err;
  }

  if ((process.env.STABILITY_API_KEY || "").trim()) {
    try {
      return await generateViaStabilityApi({
        prompt,
        aspectRatio: opts.aspectRatio,
      });
    } catch (err) {
      const a = bedrockErr instanceof Error ? bedrockErr.message : String(bedrockErr);
      const b = err instanceof Error ? err.message : String(err);
      throw new Error(`Bedrock: ${a} | Stability API: ${b}`);
    }
  }

  const msg =
    bedrockErr instanceof Error ? bedrockErr.message : String(bedrockErr);
  if (/AccessDenied|not authorized|ResourceNotFound|Legacy|end of its life/i.test(msg)) {
    throw new Error(
      "Bedrock image models (Ultra/Core) are Legacy-locked on this account. Add STABILITY_API_KEY from https://platform.stability.ai/account/keys (or ask AWS for an Active text-to-image model), then redeploy.",
    );
  }
  throw bedrockErr instanceof Error ? bedrockErr : new Error(msg);
}
