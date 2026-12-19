/// <reference types="vite/client" />
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from './api';

// Keep the hosted policy in public/_headers identical for assets bypassing this Worker.
export const CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export const securityHeaders: MiddlewareHandler<AppEnv> = async (context, next) => {
  await next();
  // Vite's development React preamble/HMR needs a different policy. Hosted builds do not.
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(context.req.url).hostname);
  if (!import.meta.env.DEV || !local) context.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  context.header('X-Frame-Options', 'DENY');
  context.header('Referrer-Policy', 'no-referrer');
  context.header('X-Content-Type-Options', 'nosniff');
};
