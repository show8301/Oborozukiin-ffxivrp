// Approved 2026-12-19. Hosted flags are deliberately separate from Staging trials.
export type ProductionSettings = {
  DEPLOYMENT_ENV?: string;
  PRODUCTION_AUTH_ENABLED?: string;
  PRODUCTION_MEDIA_ENABLED?: string;
  PRODUCTION_PBKDF2_ITERATIONS?: string;
  MEDIA_CLEANUP_ENABLED?: string;
};

export function productionConfigured(env: ProductionSettings) {
  return env.DEPLOYMENT_ENV === 'production' && env.PRODUCTION_AUTH_ENABLED === 'enabled' &&
    env.PRODUCTION_PBKDF2_ITERATIONS === '5000';
}

export function isProductionRequest(url: string, env: ProductionSettings) {
  const target = new URL(url);
  return target.origin === 'https://oborozuki-in.net' && productionConfigured(env);
}

export function hostedCleanupConfigured(env: ProductionSettings) {
  return ['staging', 'production'].includes(env.DEPLOYMENT_ENV ?? '') && env.MEDIA_CLEANUP_ENABLED === 'enabled';
}
