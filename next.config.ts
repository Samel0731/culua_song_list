import type { NextConfig } from "next";

import { archiveSource } from './data/source.mjs';

archiveSource(process.env);

const nextConfig: NextConfig = {
  reactCompiler: true,
  images: { remotePatterns: [{ protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' }] },
};

export default nextConfig;
