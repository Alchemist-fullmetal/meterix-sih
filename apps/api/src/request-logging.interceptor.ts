import { CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import type { Observable } from "rxjs";
import { finalize, tap } from "rxjs/operators";
import { DatabaseService } from "./database.service";

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  constructor(private readonly db: DatabaseService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { user?: any; phoenixRequestId?: string }>();
    const response = http.getResponse<Response>();
    const startedAt = Date.now();
    const requestId = safeRequestId(request.headers["x-request-id"]) ?? randomUUID();
    request.phoenixRequestId = requestId;
    response.setHeader("X-Request-Id", requestId);

    let errorCode: string | null = null;
    let errorStatus: number | null = null;
    return next.handle().pipe(
      tap({
        error: (error) => {
          errorCode = exceptionCode(error);
          errorStatus = error instanceof HttpException ? error.getStatus() : 500;
        }
      }),
      finalize(() => {
        const durationMs = Math.max(0, Date.now() - startedAt);
        const user = request.user;
        void this.db.query(
          `INSERT INTO api_request_log
           (id,request_id,user_id,user_role,organization_id,method,path,status_code,duration_ms,error_code,created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
           ON CONFLICT (request_id) DO NOTHING`,
          [
            `REQLOG-${randomUUID()}`,
            requestId,
            user?.id ?? null,
            user?.role ?? null,
            user?.organizationId ?? null,
            request.method,
            request.originalUrl ?? request.url,
            errorStatus ?? response.statusCode,
            durationMs,
            errorCode
          ]
        ).catch(() => undefined);
      })
    );
  }
}

function safeRequestId(value: string | string[] | undefined): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || !/^[A-Za-z0-9._:-]{1,128}$/.test(candidate)) return null;
  return candidate;
}

function exceptionCode(error: unknown): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    if (body && typeof body === "object" && "code" in body && typeof (body as any).code === "string") return (body as any).code;
    return statusCodeToErrorCode(error.getStatus());
  }
  return "INTERNAL_SERVER_ERROR";
}

export function statusCodeToErrorCode(status: number): string {
  if (status === 400) return "BAD_REQUEST";
  if (status === 401) return "UNAUTHORIZED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  if (status === 429) return "RATE_LIMITED";
  if (status >= 500) return "INTERNAL_SERVER_ERROR";
  return `HTTP_${status}`;
}
