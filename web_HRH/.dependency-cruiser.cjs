/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment:
        'El dominio de identity, appointments y diagnostics no puede depender de NestJS, Fastify, Drizzle, Redis, MinIO ni de capas externas (application, infrastructure, presentation).',
      from: { path: '^apps/api/src/modules/(identity|appointments|diagnostics)/domain' },
      to: {
        path: '(@nestjs/|fastify|drizzle-orm|ioredis|minio|modules/(identity|appointments|diagnostics)/(application|infrastructure|presentation))',
      },
    },
    {
      name: 'application-does-not-import-infrastructure',
      severity: 'error',
      comment: 'La capa de aplicación de identity, appointments y diagnostics depende de puertos, no de adaptadores concretos.',
      from: { path: '^apps/api/src/modules/(identity|appointments|diagnostics)/application' },
      to: { path: 'modules/(identity|appointments|diagnostics)/infrastructure' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    reporterOptions: {
      dot: { collapsePattern: 'node_modules/(@[^/]+/[^/]+|[^/]+)' },
    },
  },
};
