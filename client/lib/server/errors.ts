import { NextResponse } from 'next/server';
import { isProductionRuntime } from './security';

interface MongooseErrorLike {
  statusCode?: number;
  code?: number;
  name?: string;
  message?: string;
  keyValue?: Record<string, unknown>;
  errors?: Record<string, { message: string }>;
  stack?: string;
}

export function handleApiError(err: unknown): NextResponse {
  const error = (err || {}) as MongooseErrorLike;
  console.error('[API Error]:', error.message || err);

  let statusCode = error.statusCode || 500;
  let message = error.message || 'Internal Server Error';

  if (error.code === 11000) {
    statusCode = 400;
    const field = Object.keys(error.keyValue || {})[0] || 'field';
    message = `A record with that ${field} already exists.`;
  } else if (error.name === 'ValidationError' && error.errors) {
    statusCode = 400;
    message = Object.values(error.errors)
      .map((val) => val.message)
      .join(', ');
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier format.';
  } else if (statusCode >= 500 && isProductionRuntime()) {
    message = 'An unexpected server error occurred. Please try again.';
  }

  return NextResponse.json(
    {
      success: false,
      message,
      ...(!isProductionRuntime() && error.stack ? { stack: error.stack } : {}),
    },
    { status: statusCode, headers: { 'Cache-Control': 'no-store' } }
  );
}
