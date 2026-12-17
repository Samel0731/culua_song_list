import { NextResponse } from 'next/server';
import { AccessError } from '../../data/supabase/supabaseServer';
import { adminErrorMessage, rpcFailure } from './adminRequest.mjs';
export function rpcError(error:{code?:string;message:string;details?:string}) {
  const failure=rpcFailure(error);
  return Object.assign(new AccessError(failure.message,failure.status),{current:failure.current});
}
export function apiError(error: unknown) {
  // readAll keeps the database error, such as a timeout, as the cause.
  const message = error instanceof Error ? (error.cause as { message?: string } | undefined)?.message || error.message : '操作失敗';
  return NextResponse.json({ error: adminErrorMessage(message),current:error instanceof AccessError?(error as AccessError & {current?:unknown}).current:undefined }, {
    status: error instanceof AccessError ? error.status : 500, headers: { 'Cache-Control': 'private, no-store' },
  });
}
