const INSTAGRAM_USERNAME = "bluecafe.miami";
const INSTAGRAM_EMBED_URL = `https://www.instagram.com/${INSTAGRAM_USERNAME}/embed/`;
const POST_LIMIT = 4;
const CACHE_TTL_MS = 10 * 60 * 1000;
const ALLOWED_IMAGE_HOST_SUFFIXES = [".cdninstagram.com", ".fbcdn.net"];
const INSTAGRAM_REQUEST_HEADERS = {
  "User-Agent": "BlueCafeWebsite/1.0",
  Accept: "text/html,application/xhtml+xml",
};

export type InstagramPost = {
  id: string;
  shortcode: string;
  permalink: string;
  imageUrl: string;
  alt: string;
  isVideo: boolean;
};

type CacheEntry = {
  expiresAt: number;
  posts: InstagramPost[];
};

let cache: CacheEntry | null = null;

type GraphqlMediaItem = {
  shortcode_media?: {
    id?: string;
    shortcode?: string;
    is_video?: boolean;
    display_url?: string;
    edge_media_to_caption?: {
      edges?: Array<{ node?: { text?: string } }>;
    };
  };
};

function unescapeInstagramPayload(value: string): string {
  return value.replace(/\\(u[0-9a-fA-F]{4}|["\\/bfnrt])/g, (_match, seq: string) => {
    if (seq[0] === "u") {
      return String.fromCharCode(parseInt(seq.slice(1), 16));
    }

    const replacements: Record<string, string> = {
      '"': '"',
      "\\": "\\",
      "/": "/",
      b: "\b",
      f: "\f",
      n: "\n",
      r: "\r",
      t: "\t",
    };

    return replacements[seq] ?? seq;
  });
}

function extractJsonArray(source: string, start: number): string {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < source.length; i++) {
    const char = source[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "[") {
      depth += 1;
    } else if (char === "]") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, i + 1);
      }
    }
  }

  throw new Error("Instagram embed payload is missing a complete media list");
}

function captionFromMedia(media: NonNullable<GraphqlMediaItem["shortcode_media"]>): string {
  return media.edge_media_to_caption?.edges?.[0]?.node?.text?.replace(/\s+/g, " ").trim() ?? "";
}

function altFromCaption(caption: string, isVideo: boolean): string {
  if (caption) {
    return caption.length > 140 ? `${caption.slice(0, 137)}...` : caption;
  }

  return isVideo
    ? `Instagram reel from @${INSTAGRAM_USERNAME}`
    : `Instagram post from @${INSTAGRAM_USERNAME}`;
}

function permalinkForPost(shortcode: string, isVideo: boolean): string {
  return isVideo
    ? `https://www.instagram.com/reel/${shortcode}/`
    : `https://www.instagram.com/p/${shortcode}/`;
}

export function parseInstagramEmbedHtml(html: string, limit = POST_LIMIT): InstagramPost[] {
  const escapedMarker = '\\"graphql_media\\":';
  const plainMarker = '"graphql_media":';
  const escapedIndex = html.indexOf(escapedMarker);
  const plainIndex = html.indexOf(plainMarker);
  const markerIndex = escapedIndex !== -1 ? escapedIndex : plainIndex;
  if (markerIndex === -1) {
    throw new Error("Instagram embed page did not include media");
  }

  const arrayStart = html.indexOf("[", markerIndex);
  if (arrayStart === -1) {
    throw new Error("Instagram embed page did not include a media list");
  }

  const payload = escapedIndex !== -1 ? unescapeInstagramPayload(html.slice(arrayStart)) : html.slice(arrayStart);
  const media = JSON.parse(extractJsonArray(payload, 0)) as GraphqlMediaItem[];

  return media
    .map(item => item.shortcode_media)
    .filter((mediaItem): mediaItem is NonNullable<GraphqlMediaItem["shortcode_media"]> => {
      return Boolean(mediaItem?.shortcode && mediaItem.display_url);
    })
    .slice(0, limit)
    .map(mediaItem => {
      const shortcode = mediaItem.shortcode as string;
      const isVideo = Boolean(mediaItem.is_video);
      const caption = captionFromMedia(mediaItem);

      return {
        id: mediaItem.id ?? shortcode,
        shortcode,
        permalink: permalinkForPost(shortcode, isVideo),
        imageUrl: mediaItem.display_url as string,
        alt: altFromCaption(caption, isVideo),
        isVideo,
      };
    });
}

export function isAllowedInstagramImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      ALLOWED_IMAGE_HOST_SUFFIXES.some(suffix => url.hostname.endsWith(suffix))
    );
  } catch {
    return false;
  }
}

export function toProxiedImageUrl(imageUrl: string): string {
  return `/api/instagram/image?url=${encodeURIComponent(imageUrl)}`;
}

async function fetchEmbedHtml(): Promise<string> {
  const response = await fetch(INSTAGRAM_EMBED_URL, {
    headers: INSTAGRAM_REQUEST_HEADERS,
  });

  if (!response.ok) {
    throw new Error(`Instagram embed request failed with status ${response.status}`);
  }

  return response.text();
}

export async function getLatestInstagramPosts(limit = POST_LIMIT): Promise<InstagramPost[]> {
  if (cache && cache.expiresAt > Date.now()) {
    return cache.posts.slice(0, limit);
  }

  const html = await fetchEmbedHtml();
  const posts = parseInstagramEmbedHtml(html, limit).map(post => ({
    ...post,
    imageUrl: toProxiedImageUrl(post.imageUrl),
  }));

  cache = {
    posts,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return posts;
}

export async function fetchInstagramImage(imageUrl: string): Promise<{
  contentType: string;
  body: Buffer;
}> {
  if (!isAllowedInstagramImageUrl(imageUrl)) {
    throw new Error("Instagram image URL is not allowed");
  }

  const response = await fetch(imageUrl, {
    headers: {
      ...INSTAGRAM_REQUEST_HEADERS,
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    },
  });

  if (!response.ok) {
    throw new Error(`Instagram image request failed with status ${response.status}`);
  }

  return {
    contentType: response.headers.get("content-type") || "image/jpeg",
    body: Buffer.from(await response.arrayBuffer()),
  };
}
