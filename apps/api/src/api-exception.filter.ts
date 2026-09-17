import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from "@nestjs/common";
import type { Request, Response } from "express";
import { statusCodeToErrorCode } from "./request-logging.interceptor";

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    console.error("ApiExceptionFilter caught error:", exception);
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { phoenixRequestId?: string }>();
    const response = http.getResponse<Response>();

    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const raw = exception instanceof HttpException ? exception.getResponse() : null;
    const payload = normalizeExceptionPayload(raw, status);

    response.status(status).json({
      statusCode: status,
      code: payload.code,
      message: payload.message,
      details: payload.details,
      requestId: request.phoenixRequestId ?? null,
      path: request.originalUrl ?? request.url,
      timestamp: new Date().toISOString()
    });
  }
}

function normalizeExceptionPayload(raw: string | object | null, status: number) {
  let code = statusCodeToErrorCode(status);
  let message: string | string[] = status >= 500 ? "Phoenix could not complete the request." : "Request failed.";
  let details: unknown = null;

  if (typeof raw === "string") {
    message = raw;
  } else if (raw && typeof raw === "object") {
    const body = raw as Record<string, unknown>;
    if (typeof body.code === "string" && body.code.trim()) code = body.code.trim();
    if (typeof body.message === "string" || Array.isArray(body.message)) message = body.message as string | string[];
    if (body.error !== undefined || body.details !== undefined) details = body.details ?? body.error;
  }

  return { code, message, details };
}
