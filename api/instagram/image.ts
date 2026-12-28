import type { IncomingMessage, ServerResponse } from "node:http";
import { fetchInstagramImage } from "../../server/_core/instagram.js";

function getImageUrl(req: IncomingMessage): string {
  const host = req.headers.host ?? "localhost";
  const url = new URL(req.url ?? "", `https://${host}`);
  return url.searchParams.get("url") ?? "";
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const image = await fetchInstagramImage(getImageUrl(req));
    res.statusCode = 200;
    res.setHeader("Content-Type", image.contentType);
    res.setHeader("Cache-Control", "public, max-age=600");
    res.end(image.body);
  } catch (error) {
    console.error("[Instagram] Failed to proxy image:", error);
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Unable to load Instagram image" }));
  }
}
