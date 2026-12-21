import { type MetadataRoute } from "next";

import { env, isPreview, isProduction } from "@/lib/consts";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  // A Workers Preview builds with NODE_ENV=production, so NODE_ENV alone does
  // not separate a preview from the live site. Previews deny every bot.
  if (isProduction && !isPreview) {
    // Allow all bots on production domain
    return {
      rules: [
        {
          userAgent: "*",
          allow: "/",
        },
        {
          userAgent: "StartupHub.ai-AgentReadinessBot",
          allow: "/",
        },
      ],
      sitemap: `${env.baseUrl}/sitemap-index.xml`,
    };
  } else {
    // Deny all bots on non-production domains (staging, localhost, etc.)
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }
}
