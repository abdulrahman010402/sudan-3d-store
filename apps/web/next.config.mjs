/** @type {import('next').NextConfig} */
export default {
  transpilePackages: ["@store/core", "@store/database", "@store/shared"],
  serverExternalPackages: ["@prisma/client", "ioredis"],
};
