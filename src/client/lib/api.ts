import type { EditorSubmitRequest, EditorSubmitResponse, FinishRequest, FinishResponse, ShareResponse, StateResponse } from '../../shared/api';

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}${location.search.includes('mock') ? location.search : ''}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({ ok: false, message: 'No connection.' }))) as T & { message?: string };
  if (!res.ok) throw new Error(data.message ?? `Error ${res.status}`);
  return data;
}

export const api = {
  state: () => call<StateResponse>('state'),
  finish: (b: FinishRequest) => call<FinishResponse>('finish', b),
  stall: () => call<{ ok: boolean; stalls: number }>('stall', {}),
  share: () => call<ShareResponse>('share', {}),
  subscribe: () => call<ShareResponse>('subscribe', {}),
  submitMap: (b: EditorSubmitRequest) => call<EditorSubmitResponse>('maps', b),
};
