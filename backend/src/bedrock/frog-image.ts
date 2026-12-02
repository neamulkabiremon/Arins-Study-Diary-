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

export type FrogImageResult = {
  base64: string;
  mimeType: "image/png" | "image/jpeg";
  modelId: string;
};

/**
 * Text-to-image via Stability AI Stable Image Ultra on Bedrock.
 * Enable the model in Bedrock Model Access if Invoke fails with AccessDenied.
 */
export async function generateFrogImage(opts: {
  prompt: string;
  aspectRatio?: string;
}): Promise<FrogImageResult> {
  const prompt = opts.prompt.trim().slice(0, 4000);
  if (!prompt) throw new Error("Image prompt is empty");

  const modelId = imageModelId();
  const client = new BedrockRuntimeClient({});
  try {
    const response = await client.send(
      new InvokeModelCommand({
        modelId,
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          prompt,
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
    if (reason) {
      throw new Error(`Image generation filtered: ${reason}`);
    }
    const base64 = parsed.images?.[0];
    if (!base64?.trim()) throw new Error("Image model returned no image");
    return { base64: base64.trim(), mimeType: "image/png", modelId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/AccessDenied|not authorized|ResourceNotFound|end of its life/i.test(msg)) {
      throw new Error(
        "Image model unavailable. In AWS Bedrock → Model access, enable Stability AI Stable Image Ultra (stability.stable-image-ultra-v1:1), then retry.",
      );
    }
    throw err instanceof Error ? err : new Error(msg);
  }
}
