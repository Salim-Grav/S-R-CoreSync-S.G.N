import { describe, it, expect, vi, afterEach } from "vitest";
import { extractRssImageUrls, extractArticles } from "../extractor";

describe("extractRssImageUrls", () => {
  const channelLogo = "https://example.com/static/logo.png";

  it("uses only item-level media and ignores the channel logo", () => {
    const item = `<item>
      <media:content url="https://example.com/photos/story.jpg" medium="image" type="image/jpeg" />
      <enclosure url="https://example.com/audio/talk.mp3" type="audio/mpeg" />
    </item>`;
    const content = `<img src="${channelLogo}" /><img src="https://example.com/photos/second.webp" />`;
    expect(extractRssImageUrls(item, content, channelLogo)).toEqual([
      "https://example.com/photos/story.jpg",
      "https://example.com/photos/second.webp",
    ]);
  });

  it("drops generic icons and duplicate urls", () => {
    const item = `<item>
      <media:thumbnail url="https://example.com/photos/a.jpg" />
      <media:thumbnail url="https://example.com/photos/a.jpg" />
      <enclosure url="https://example.com/favicon.ico" type="image/x-icon" />
    </item>`;
    expect(extractRssImageUrls(item, "", null)).toEqual(["https://example.com/photos/a.jpg"]);
  });

  it("returns nothing when the item only carries the channel image", () => {
    const item = "<item><title>Story</title></item>";
    expect(extractRssImageUrls(item, `<img src="${channelLogo}" />`, channelLogo)).toEqual([]);
  });

  it("supports Atom link rel=enclosure with image type and decodes &amp; in URLs", () => {
    const item = `<item>
      <link rel="enclosure" href="https://example.com/photos/atom.jpg?w=1200&amp;h=630" type="image/jpeg" />
      <enclosure url="https://example.com/video/clip.mp4" type="video/mp4" />
      <media:content url="https://example.com/photos/media.jpg" medium="image" type="image" />
    </item>`;
    expect(extractRssImageUrls(item, "", null)).toEqual([
      "https://example.com/photos/media.jpg",
      "https://example.com/photos/atom.jpg?w=1200&h=630",
    ]);
  });

  it("extracts protocol-relative and lazy-loaded data-src images from HTML", () => {
    const content = `<p><img src="data:image/gif;base64,AAA" data-src="https://example.com/photos/lazy.jpg?w=800&amp;q=70" /></p>
      <p><img src="//cdn.example.com/photo.webp" /></p>`;
    expect(extractRssImageUrls("<item></item>", content, null)).toEqual([
      "https://example.com/photos/lazy.jpg?w=800&q=70",
      "https://cdn.example.com/photo.webp",
    ]);
  });
});

describe("extractArticles — RSS", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("merges description + content:encoded images and decodes escaped markup", async () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <image><url>https://example.com/static/logo.png</url></image>
      <item>
        <title>Story title</title>
        <link>https://example.com/news/story-1</link>
        <description>&lt;p&gt;&lt;img src="data:image/gif;base64,AAA" data-src="https://cdn.example.com/photos/lead.jpg?w=800&amp;q=70" /&gt;&lt;/p&gt;</description>
        <content:encoded><![CDATA[<p>Body</p><p><img src="//cdn.example.com/photos/body.webp" /></p>]]></content:encoded>
      </item>
    </channel></rss>`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(xml, { status: 200, headers: { "content-type": "application/xml" } }))
    );
    const [article] = await extractArticles({
      name: "test-rss",
      type: "rss",
      url: "https://example.com/feed",
      enabled: true,
    });
    expect(article.mediaUrls).toEqual([
      "https://cdn.example.com/photos/body.webp",
      "https://cdn.example.com/photos/lead.jpg?w=800&q=70",
    ]);
    expect(article.image).toBe("https://cdn.example.com/photos/body.webp");
  });
});
