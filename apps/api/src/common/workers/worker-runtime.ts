/**
 * Parse an explicit worker opt-in.
 *
 * Scheduled/background work is disabled unless the operator sets the
 * corresponding environment variable to the literal value "true".
 * Missing, blank, misspelled and other values all fail closed.
 */
export function isWorkerEnabled(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'true';
}
