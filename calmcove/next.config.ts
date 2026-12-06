import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CalmCove is entirely per-user and dynamic: every page reads the session and
  // the local database. Next 16's Cache Components model is designed for
  // partially prerendered content, which does not apply here, so it is disabled
  // deliberately (see docs/progress.md -> Implementation choices).
  cacheComponents: false,
  // Keep the dev overlay out of screenshots used for reference comparison.
  devIndicators: false,
  // The verification harness drives the dev server over 127.0.0.1, which Next
  // otherwise blocks for dev-only resources such as HMR.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Remote thumbnails come from YouTube's public image hosts and are rendered
  // with plain <img> so no image optimizer configuration is required.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "yt3.ggpht.com" },
    ],
  },
};

export default nextConfig;
