import {
  generateArticleJsonLd,
  generateBlogJsonLd,
  generateBlogPostJsonLd,
  generateOrganizationData,
  generateOrganizationJsonLd,
  generateServiceData,
  generateServiceJsonLd,
  generateWebPageJsonLd,
  generateWebSiteData,
  generateWebSiteJsonLd,
} from "../json-ld";
import type { Article } from "../json-ld/article";
import type { BlogPostData } from "../types/blog";

jest.mock("../consts", () => ({
  env: { baseUrl: "https://gettravelvisa.com" },
}));

const baseUrl = "https://gettravelvisa.com";

const t = (key: string) => `t:${key}`;

const organization = {
  name: "GetTravelVisa.com",
  url: baseUrl,
  logo: `${baseUrl}/logo.png`,
  description: "Visa applications, handled",
  contactPoint: {
    contactType: "customer support",
    email: "info@gettravelvisa.com",
  },
  address: {
    addressCountry: "AE",
  },
};

describe("generateOrganizationJsonLd", () => {
  it("keeps the required fields and adds each optional one it is given", () => {
    expect(generateOrganizationJsonLd(organization)).toEqual({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: organization.name,
      url: organization.url,
      logo: organization.logo,
      description: organization.description,
      contactPoint: organization.contactPoint,
      address: organization.address,
    });
  });

  it("omits optional fields that are not given", () => {
    const schema = generateOrganizationJsonLd({
      name: "GetTravelVisa.com",
      url: baseUrl,
    });

    expect(schema).toEqual({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "GetTravelVisa.com",
      url: baseUrl,
    });
    expect(schema).not.toHaveProperty("logo");
    expect(schema).not.toHaveProperty("contactPoint");
    expect(schema).not.toHaveProperty("address");
  });
});

describe("generateOrganizationData", () => {
  it("builds the organization from translations and the site base URL", () => {
    expect(generateOrganizationData(t)).toEqual({
      name: "t:jsonld.organization.name",
      url: baseUrl,
      logo: `${baseUrl}/logo.png`,
      description: "t:jsonld.organization.description",
      contactPoint: {
        contactType: "t:jsonld.organization.contact_type",
        email: "info@gettravelvisa.com",
      },
    });
  });
});

describe("generateWebSiteJsonLd", () => {
  it("includes description and search action only when provided", () => {
    const withAction = generateWebSiteJsonLd({
      name: "GetTravelVisa.com",
      url: baseUrl,
      description: "Visa applications",
      potentialAction: {
        "@type": "SearchAction",
        target: `${baseUrl}/search?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    });

    expect(withAction["@type"]).toBe("WebSite");
    expect(withAction.description).toBe("Visa applications");
    expect(withAction.potentialAction).toBeDefined();

    const bare = generateWebSiteJsonLd({
      name: "GetTravelVisa.com",
      url: baseUrl,
    });
    expect(bare).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "GetTravelVisa.com",
      url: baseUrl,
    });
  });
});

describe("generateWebSiteData", () => {
  it("points the search action at the site search route", () => {
    const data = generateWebSiteData(t);

    expect(data.name).toBe("t:jsonld.website.name");
    expect(data.url).toBe(baseUrl);
    expect(data.description).toBe("t:jsonld.website.description");
    expect(data.potentialAction?.target).toEqual({
      "@type": "EntryPoint",
      urlTemplate: `${baseUrl}/search?q={search_term_string}`,
    });
    expect(data.potentialAction?.["query-input"]).toBe(
      "required name=search_term_string"
    );
  });
});

describe("generateWebPageJsonLd", () => {
  it("carries every optional block it is given", () => {
    const schema = generateWebPageJsonLd({
      name: "Terms",
      description: "Terms of service",
      url: `${baseUrl}/en/terms`,
      isPartOf: { name: "GetTravelVisa.com", url: baseUrl },
      breadcrumb: {
        itemListElement: [{ position: 1, name: "Home", item: `${baseUrl}/en` }],
      },
      mainEntity: { "@type": "Thing", name: "Terms" },
    });

    expect(schema["@type"]).toBe("WebPage");
    expect(schema.name).toBe("Terms");
    expect(schema.description).toBe("Terms of service");
    expect(schema.url).toBe(`${baseUrl}/en/terms`);
    expect(schema.isPartOf).toEqual({
      name: "GetTravelVisa.com",
      url: baseUrl,
    });
    expect(schema.breadcrumb?.itemListElement).toHaveLength(1);
    expect(schema.mainEntity).toEqual({ "@type": "Thing", name: "Terms" });
  });

  it("omits optional blocks that are not given", () => {
    const schema = generateWebPageJsonLd({
      name: "Terms",
      url: `${baseUrl}/en/terms`,
    });

    expect(schema).toEqual({
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: "Terms",
      url: `${baseUrl}/en/terms`,
    });
  });
});

describe("generateArticleJsonLd", () => {
  const article: Article = {
    headline: "Visa to Japan",
    description: "How to apply",
    image: `${baseUrl}/cover.png`,
    author: { name: "Hazem" },
    publisher: {
      name: "GetTravelVisa.com",
      logo: { url: `${baseUrl}/logo.png`, width: 200, height: 60 },
    },
    datePublished: "2026-01-01T00:00:00.000Z",
    mainEntityOfPage: { "@type": "WebPage", "@id": `${baseUrl}/en/blog/japan` },
  };

  it("wraps a string image in an ImageObject and defaults the author type", () => {
    const schema = generateArticleJsonLd(article);

    expect(schema["@type"]).toBe("Article");
    expect(schema.image).toEqual({
      "@type": "ImageObject",
      url: `${baseUrl}/cover.png`,
    });
    expect(schema.author["@type"]).toBe("Person");
    expect(schema.publisher.logo).toEqual({
      "@type": "ImageObject",
      url: `${baseUrl}/logo.png`,
      width: 200,
      height: 60,
    });
    expect(schema).not.toHaveProperty("dateModified");
    expect(schema).not.toHaveProperty("keywords");
  });

  it("keeps an image object's dimensions and an explicit author type", () => {
    const schema = generateArticleJsonLd({
      ...article,
      image: { url: `${baseUrl}/cover.png`, width: 1200, height: 630 },
      author: { name: "GetTravelVisa.com", "@type": "Organization" },
      dateModified: "2026-02-01T00:00:00.000Z",
      articleSection: "Asia",
      keywords: "japan, visa",
    });

    expect(schema.image).toEqual({
      "@type": "ImageObject",
      url: `${baseUrl}/cover.png`,
      width: 1200,
      height: 630,
    });
    expect(schema.author["@type"]).toBe("Organization");
    expect(schema.dateModified).toBe("2026-02-01T00:00:00.000Z");
    expect(schema.articleSection).toBe("Asia");
    expect(schema.keywords).toBe("japan, visa");
  });

  it("falls back to the author's `type` field when `@type` is absent", () => {
    const schema = generateArticleJsonLd({
      ...article,
      author: { name: "GetTravelVisa.com", type: "Organization" },
    });

    expect(schema.author["@type"]).toBe("Organization");
  });
});

describe("generateServiceJsonLd", () => {
  it("renders the provider as an Organization and keeps optional fields", () => {
    const schema = generateServiceJsonLd({
      name: "Tourist visa",
      description: "A tourist visa application",
      provider: organization,
      areaServed: "Japan",
      serviceType: "Visa application",
    });

    expect(schema["@type"]).toBe("Service");
    expect(schema.provider).toEqual(generateOrganizationJsonLd(organization));
    expect(schema.areaServed).toBe("Japan");
    expect(schema.serviceType).toBe("Visa application");
  });

  it("omits areaServed and serviceType when they are not given", () => {
    const schema = generateServiceJsonLd({
      name: "Tourist visa",
      description: "A tourist visa application",
      provider: organization,
    });

    expect(schema).not.toHaveProperty("areaServed");
    expect(schema).not.toHaveProperty("serviceType");
  });
});

describe("generateServiceData", () => {
  it("passes the organization through and fills the rest from translations", () => {
    expect(generateServiceData(t, organization)).toEqual({
      name: "t:jsonld.service.name",
      description: "t:jsonld.service.description",
      provider: organization,
      areaServed: "t:jsonld.service.area_served",
      serviceType: "t:jsonld.service.service_type",
    });
  });
});

describe("generateBlogJsonLd", () => {
  it("lists each post as a BlogPosting and keeps the optional ones out when absent", () => {
    const schema = generateBlogJsonLd({
      name: "Blog",
      description: "Visa guides",
      url: `${baseUrl}/en/blog`,
      posts: [
        {
          headline: "Visa to Japan",
          url: `${baseUrl}/en/blog/visa-to-japan`,
          image: `${baseUrl}/cover.png`,
          datePublished: "2026-01-01T00:00:00.000Z",
        },
        { headline: "Visa to Oman", url: `${baseUrl}/en/blog/visa-to-oman` },
      ],
    });

    expect(schema["@type"]).toBe("Blog");
    expect(schema.name).toBe("Blog");
    expect(schema.description).toBe("Visa guides");
    expect(schema.blogPost).toHaveLength(2);
    expect(schema.blogPost[0]).toEqual({
      "@type": "BlogPosting",
      headline: "Visa to Japan",
      url: `${baseUrl}/en/blog/visa-to-japan`,
      image: `${baseUrl}/cover.png`,
      datePublished: "2026-01-01T00:00:00.000Z",
    });
    expect(schema.blogPost[1]).toEqual({
      "@type": "BlogPosting",
      headline: "Visa to Oman",
      url: `${baseUrl}/en/blog/visa-to-oman`,
    });
  });

  it("omits the description when it is not given", () => {
    const schema = generateBlogJsonLd({
      name: "Blog",
      url: `${baseUrl}/en/blog`,
      posts: [],
    });

    expect(schema).not.toHaveProperty("description");
    expect(schema.blogPost).toEqual([]);
  });
});

describe("generateBlogPostJsonLd", () => {
  const post: BlogPostData = {
    slug: "visa-to-japan",
    title: "Visa to Japan",
    description: "How to apply",
    content: "<p>Body</p>",
    author: "Hazem",
    publishedAt: "2026-01-01T00:00:00.000Z",
    lastUpdated: "2026-02-01T00:00:00.000Z",
    image: `${baseUrl}/cover.png`,
    destinations: ["JP"],
    tags: ["japan", "asia"],
    isPublished: true,
  };

  it("builds the Article schema from a stored post", () => {
    const schema = generateBlogPostJsonLd(post, "en", baseUrl, t);

    expect(schema.headline).toBe("Visa to Japan");
    expect(schema.description).toBe("How to apply");
    expect(schema.image).toEqual({
      url: `${baseUrl}/cover.png`,
      width: 1200,
      height: 630,
    });
    expect(schema.author).toEqual({ name: "Hazem", "@type": "Person" });
    expect(schema.publisher.name).toBe("t:jsonld.organization.name");
    expect(schema.dateModified).toBe("2026-02-01T00:00:00.000Z");
    expect(schema.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": `${baseUrl}/en/blog/visa-to-japan`,
    });
    expect(schema.keywords).toBe("japan, asia");
  });

  it("falls back to the published date and an empty keyword list", () => {
    const schema = generateBlogPostJsonLd(
      {
        ...post,
        lastUpdated: undefined,
        tags: undefined as unknown as string[],
      },
      "ar",
      baseUrl,
      t
    );

    expect(schema.dateModified).toBe("2026-01-01T00:00:00.000Z");
    expect(schema.keywords).toBe("");
    expect(schema.mainEntityOfPage["@id"]).toBe(
      `${baseUrl}/ar/blog/visa-to-japan`
    );
  });
});
