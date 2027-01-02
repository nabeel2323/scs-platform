import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * Global exception filter — produces RFC 7807 `application/problem+json` responses.
 *
 * Per RFC 7807 the Content-Type MUST be `application/problem+json`.
 * Shape: { type, title, status, detail, instance, ...extensions }
 */

/**
 * Postgres SQLSTATE → client-error mapping.
 *
 * Without this, a malformed path or query param compared against a `uuid`
 * column (e.g. `GET /v1/stores/gulf-tech`) reaches the driver, raises 22P02,
 * and surfaces as an opaque 500 — indistinguishable from a real server fault
 * and wrong for the client, which sent bad input.
 */
const PG_CLIENT_ERRORS: Record<string, { status: HttpStatus; title: string; detail: string }> = {
  '22P02': {
    status: HttpStatus.BAD_REQUEST,
    title: 'Malformed identifier',
    detail: 'An identifier or value has an invalid format',
  },
  '22007': {
    status: HttpStatus.BAD_REQUEST,
    title: 'Malformed date',
    detail: 'A date value has an invalid format',
  },
  '22001': {
    status: HttpStatus.BAD_REQUEST,
    title: 'Value too long',
    detail: 'One or more values exceed the allowed length',
  },
  '23514': {
    status: HttpStatus.BAD_REQUEST,
    title: 'Value violates constraint',
    detail: 'The supplied values do not meet the required rules',
  },
  '23505': {
    status: HttpStatus.CONFLICT,
    title: 'Already exists',
    detail: 'A record with these details already exists',
  },
  '23503': {
    status: HttpStatus.CONFLICT,
    title: 'Referenced record missing',
    detail: 'A related record could not be found',
  },
};

/** Duck-typed driver error; avoids coupling this filter to the `pg` package. */
function sqlStateOf(exception: unknown): string | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const code = (exception as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let title = 'Internal server error';
    let detail = 'An unexpected error occurred';
    let type = 'https://api.scsp.dev/errors/server/internal';
    const extensions: Record<string, unknown> = {};
    let hasCustomType = false;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exResponse = exception.getResponse();

      if (typeof exResponse === 'object' && exResponse !== null) {
        const ex = exResponse as Record<string, unknown>;

        // class-validator returns message as string[]
        const rawMessage = ex['message'];
        if (Array.isArray(rawMessage)) {
          title = 'Validation failed';
          detail = rawMessage.join('; ');
          extensions['errors'] = rawMessage;
        } else {
          title = (ex['title'] as string) || (ex['error'] as string) || exception.message;
          detail = (ex['detail'] as string) || (ex['message'] as string) || exception.message;
        }

        if (typeof ex['type'] === 'string') {
          type = ex['type'];
          hasCustomType = true;
        }

        // Preserve explicitly supported RFC 7807 extensions. Keep this
        // allowlist narrow so arbitrary exception payloads cannot leak.
        for (const key of [
          'deltas',
          'field',
          'code',
          'remainingAttempts',
          'retryAfterSeconds',
          'limit',
          // Optimistic-lock conflict metadata used by governance clients to
          // refresh the authoritative state before retrying an edit.
          'currentStatus',
          'currentUpdatedAt',
        ]) {
          if (ex[key] !== undefined) extensions[key] = ex[key];
        }
      } else if (typeof exResponse === 'string') {
        title = exception.message;
        detail = exResponse;
      } else {
        title = exception.message;
        detail = exception.message;
      }

      // Map status to error family URI
      const family = this.getFamily(status);
      if (!hasCustomType) {
        type = `https://api.scsp.dev/errors/${family}/${status}`;
      }
    } else {
      // Keep unexpected failures diagnosable without logging exception messages,
      // SQL text, bound values, request headers, or request bodies.
      const diagnostic = {
        name: exception instanceof Error ? exception.name : typeof exception,
        sqlState: sqlStateOf(exception),
        method: request.method,
        path: request.path,
        stack: exception instanceof Error ? exception.stack?.split('\n').slice(1).join('\n') : undefined,
      };
      this.logger.error(JSON.stringify(diagnostic));

      // Not an HttpException: check whether the driver reported a client fault.
      const sqlState = sqlStateOf(exception);
      const mapped = sqlState ? PG_CLIENT_ERRORS[sqlState] : undefined;
      if (mapped) {
        status = mapped.status;
        title = mapped.title;
        // Driver messages can contain SQL, constraint names and submitted values.
        // Return only the stable, reviewed message for this SQLSTATE.
        detail = mapped.detail;
        type = `https://api.scsp.dev/errors/client/${mapped.status}`;
        extensions['code'] = sqlState;
      }
    }

    // RFC 7807: Content-Type MUST be application/problem+json
    response.setHeader('Content-Type', 'application/problem+json');

    // Rate-limit (429) responses advertise the window state via standard headers
    // so browser clients can render a remaining-attempts / retry-after UX. These
    // header names are whitelisted in the CORS `exposedHeaders` (see main.ts).
    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      if (extensions['limit'] !== undefined) {
        response.setHeader('X-RateLimit-Limit', String(extensions['limit']));
      }
      if (extensions['remainingAttempts'] !== undefined) {
        response.setHeader('X-RateLimit-Remaining', String(extensions['remainingAttempts']));
      }
      if (extensions['retryAfterSeconds'] !== undefined) {
        const retryAfter = Number(extensions['retryAfterSeconds']);
        response.setHeader('Retry-After', String(retryAfter));
        response.setHeader('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + retryAfter));
      }
    }

    response.status(status).json({
      type,
      title,
      status,
      detail,
      instance: request.url,
      ...extensions,
    });
  }

  private getFamily(status: number): string {
    if (status >= 400 && status < 500) return 'client';
    if (status >= 500) return 'server';
    return 'unknown';
  }
}
