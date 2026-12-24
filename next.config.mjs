/* O site é feito de arquivos prontos na pasta public. O Next entra só pra rodar o servidor em /api/site. */
const SEGURANCA = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];

export default {
  poweredByHeader: false,
  async rewrites() {
    return { beforeFiles: [{ source: '/', destination: '/index.html' }] };
  },
  async redirects() {
    return ['/painel', '/admin'].map((source) => ({ source, destination: '/#painel', permanent: false }));
  },
  async headers() {
    return [
      { source: '/:caminho*', headers: SEGURANCA },
      { source: '/:pasta(img|fontes)/:arquivo*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
    ];
  },
};
