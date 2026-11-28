import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, wishlist } from "../mongo.js";
import { wishlistCreateSchema } from "../schema.js";

export async function handleListWishlist(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const col = await wishlist();
  const items = await col
    .find({ ownerId: user.id })
    .sort({ createdAt: -1 })
    .limit(40)
    .toArray();
  return json(
    200,
    {
      items: items.map((i) => ({
        id: String(i._id),
        choice: i.choice,
        label: i.label,
        url: i.url ?? null,
        createdAt: i.createdAt.toISOString(),
      })),
    },
    event,
  );
}

export async function handleCreateWishlistItem(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = wishlistCreateSchema.parse(parseJsonBody(event));
  const col = await wishlist();
  const doc = {
    ownerId: user.id,
    choice: body.choice,
    label: body.label.trim(),
    url: body.url?.trim() || null,
    createdAt: new Date(),
  };
  const result = await col.insertOne(doc);
  return json(
    200,
    {
      item: {
        id: String(result.insertedId),
        choice: doc.choice,
        label: doc.label,
        url: doc.url,
        createdAt: doc.createdAt.toISOString(),
      },
    },
    event,
  );
}

export async function handleDeleteWishlistItem(
  event: APIGatewayProxyEventV2,
  itemId: string,
) {
  const user = await requireUser(event);
  let _id: ObjectId;
  try {
    _id = new ObjectId(itemId);
  } catch {
    return json(400, { error: "Invalid wishlist id" }, event);
  }
  const col = await wishlist();
  const result = await col.deleteOne({ _id, ownerId: user.id });
  if (result.deletedCount === 0) {
    return json(404, { error: "Item not found" }, event);
  }
  return json(200, { ok: true }, event);
}
