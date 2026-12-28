import { describe, expect, it } from "vitest";
import {
  isAllowedInstagramImageUrl,
  parseInstagramEmbedHtml,
} from "./_core/instagram";

const embedHtml = String.raw`
<script>
s.handle({"context":"{\"graphql_media\":[{\"shortcode_media\":{\"id\":\"1\",\"shortcode\":\"AAA111\",\"is_video\":true,\"display_url\":\"https:\\/\\/scontent.cdninstagram.com\\/reel.jpg\",\"edge_media_to_caption\":{\"edges\":[{\"node\":{\"text\":\"Holiday reel from the deck\"}}]}}},{\"shortcode_media\":{\"id\":\"2\",\"shortcode\":\"BBB222\",\"is_video\":false,\"display_url\":\"https:\\/\\/scontent.cdninstagram.com\\/post.jpg\",\"edge_media_to_caption\":{\"edges\":[{\"node\":{\"text\":\"Blue lemonade on the colorful table\"}}]}}},{\"shortcode_media\":{\"id\":\"3\",\"shortcode\":\"CCC333\",\"is_video\":false,\"display_url\":\"https:\\/\\/scontent.cdninstagram.com\\/carousel.jpg\",\"edge_media_to_caption\":{\"edges\":[]}}},{\"shortcode_media\":{\"id\":\"4\",\"shortcode\":\"DDD444\",\"is_video\":true,\"display_url\":\"https:\\/\\/scontent.cdninstagram.com\\/reel-2.jpg\",\"edge_media_to_caption\":{\"edges\":[{\"node\":{\"text\":\"Fourth post\"}}]}}},{\"shortcode_media\":{\"id\":\"5\",\"shortcode\":\"EEE555\",\"is_video\":false,\"display_url\":\"https:\\/\\/scontent.cdninstagram.com\\/old.jpg\",\"edge_media_to_caption\":{\"edges\":[{\"node\":{\"text\":\"Should be ignored\"}}]}}}]}"});
</script>
`;

describe("Instagram embed parser", () => {
  it("returns the latest four posts with permalinks and alt text", () => {
    const posts = parseInstagramEmbedHtml(embedHtml);

    expect(posts).toHaveLength(4);
    expect(posts[0]).toMatchObject({
      shortcode: "AAA111",
      permalink: "https://www.instagram.com/reel/AAA111/",
      imageUrl: "https://scontent.cdninstagram.com/reel.jpg",
      alt: "Holiday reel from the deck",
      isVideo: true,
    });
    expect(posts[1]).toMatchObject({
      shortcode: "BBB222",
      permalink: "https://www.instagram.com/p/BBB222/",
      alt: "Blue lemonade on the colorful table",
    });
    expect(posts[2]?.alt).toBe("Instagram post from @bluecafe.miami");
    expect(posts[3]?.shortcode).toBe("DDD444");
  });

  it("allows only Instagram CDN image hosts", () => {
    expect(
      isAllowedInstagramImageUrl("https://scontent-iad6-1.cdninstagram.com/v/photo.jpg")
    ).toBe(true);
    expect(isAllowedInstagramImageUrl("https://example.com/photo.jpg")).toBe(false);
  });
});
