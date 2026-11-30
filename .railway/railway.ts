import { defineRailway, project, service } from 'railway/iac';

export const partial = 'portal-hrh';

export default defineRailway(() => {
  const portal = service('Proyecto_Hospital', {
    build: {
      builder: 'DOCKERFILE',
      dockerfilePath: 'Dockerfile',
    },
    deploy: {
      healthcheckPath: '/api/v1/health',
      healthcheckTimeout: 120,
      restartPolicyType: 'ON_FAILURE',
      restartPolicyMaxRetries: 5,
    },
  });

  return project('radiant-love', { resources: [portal] });
});
