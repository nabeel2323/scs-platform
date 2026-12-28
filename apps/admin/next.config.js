/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@scs/ui-kit', '@scs/contracts', '@scs/env', '@scs/i18n'],
  output: 'standalone',
};

module.exports = nextConfig;
