import type { IncomingMessage, ServerResponse } from "node:http";
import { getLatestInstagramPosts } from "../../server/_core/instagram.js";

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  try {
    const posts = await getLatestInstagramPosts(4);
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=300");
    res.end(JSON.stringify(posts));
  } catch (error) {
    console.error("[Instagram] Failed to load posts:", error);
    res.statusCode = 502;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Unable to load Instagram posts" }));
  }
}
