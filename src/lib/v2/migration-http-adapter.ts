import {
  evaluateMigrationRequest,
  type MigrationEvaluationResult,
  type MigrationRuntimeConfig,
} from './migration-engine';

/**
 * Rainguard V2.0 HTTP 301 Response Adapter (STEP 05A — ISOLATED)
 * - Explicitly returns HTTP 301 (Moved Permanently), NOT Next.js default 308 (Permanent Redirect).
 * - NOT wired to live middleware/proxy in STEP 05A.
 */

export interface MigrationHttpAdapterResult {
  readonly evaluation: MigrationEvaluationResult;
  readonly response: Response | null;
}

export function buildExplicit301Response(destinationUrl: string): Response {
  return new Response(null, {
    status: 301,
    headers: {
      Location: destinationUrl,
      'Cache-Control': 'public, max-age=3600',
      'X-Rainguard-Migration': 'v2-sequential-301',
    },
  });
}

export function handleMigrationHttpAdapter(
  rawRequestUrl: string,
  config: MigrationRuntimeConfig = {}
): MigrationHttpAdapterResult {
  const evaluation = evaluateMigrationRequest(rawRequestUrl, config);
  if (!evaluation.shouldRedirect || !evaluation.destinationUrl || evaluation.statusCode !== 301) {
    return { evaluation, response: null };
  }
  return {
    evaluation,
    response: buildExplicit301Response(evaluation.destinationUrl),
  };
}
