import { type SyncPackage, parsePackage } from '../offline-sync/engine';
import type { BackupGroup } from '../record-transfer/backup';

export interface CloudConnection { scope: string }
export interface CloudReply { scope: string; cursor: string; acceptedIds: string[]; incoming: SyncPackage }
export interface CloudTransport {
  connect(): Promise<CloudConnection>;
  exchange(scope: string, groups: BackupGroup[], cursor: string | null, outgoing: SyncPackage): Promise<CloudReply>;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function parseConnection(value: unknown): CloudConnection {
  if (!record(value) || value.version !== 1 || typeof value.scope !== 'string' || !value.scope) {
    throw new Error('Cloud sync is not available for this account.');
  }
  return { scope: value.scope };
}
export function parseReply(value: unknown, outgoing: SyncPackage): CloudReply {
  const connection = parseConnection(value);
  if (!record(value) || typeof value.cursor !== 'string' || !value.cursor || !Array.isArray(value.acceptedIds)) {
    throw new Error('The cloud response could not be read.');
  }
  const sent = new Set(outgoing.changes.map(c => c.id));
  if (!value.acceptedIds.every(id => typeof id === 'string' && sent.has(id))) throw new Error('Invalid cloud acknowledgement.');
  const incoming = parsePackage(JSON.stringify(value.incoming));
  return { ...connection, cursor: value.cursor, acceptedIds: [...new Set(value.acceptedIds as string[])], incoming };
}

/** Uses the project's existing Supabase client. No records are sent by the connection check. */
async function invoke(body: Record<string, unknown>): Promise<unknown> {
  const { supabase } = await import('@/integrations/supabase/client');
  const { data, error } = await supabase.functions.invoke('tastehealth-sync', { body });
  if (error) throw new Error('Cloud sync is unavailable. Check the connection and account setup.');
  return data;
}
export const cloudTransport: CloudTransport = {
  connect: async () => parseConnection(await invoke({ operation: 'connect', version: 1 })),
  exchange: async (scope, groups, cursor, outgoing) => parseReply(await invoke({
    operation: 'exchange', version: 1, scope, groups, cursor, outgoing,
  }), outgoing),
};
