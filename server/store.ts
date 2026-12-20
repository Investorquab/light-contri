// Storage: Upstash Redis over REST on Vercel, a JSON folder on a VPS, or memory for tests.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Building } from '../shared/model.js';

export interface Stored { b: Building; adminKey: string; v: number }
export interface Store {
  get(id: string): Promise<Stored | null>;
  /** Writes only if the stored version is still `expect` (0 = must not exist). Returns false on a clash. */
  put(s: Stored, expect: number): Promise<boolean>;
  kind: string;
}

class MemoryStore implements Store {
  kind = 'memory';
  m = new Map<string, string>();
  async get(id: string) { const v = this.m.get(id); return v ? (JSON.parse(v) as Stored) : null; }
  async put(s: Stored, expect: number) {
    // check and write with no await in between, so it is atomic in one process
    const raw = this.m.get(s.b.id);
    const v = raw ? (JSON.parse(raw) as Stored).v : 0;
    if (v !== expect) return false;
    this.m.set(s.b.id, JSON.stringify(s));
    return true;
  }
}

class FileStore implements Store {
  kind = 'file';
  private lock = Promise.resolve();
  constructor(private dir: string) {}
  private file(id: string) { return path.join(this.dir, id.replace(/[^\w-]/g, '') + '.json'); }
  async get(id: string) {
    try { return JSON.parse(await fs.readFile(this.file(id), 'utf8')) as Stored; } catch { return null; }
  }
  put(s: Stored, expect: number) {
    const run = async () => {
      const cur = await this.get(s.b.id);
      if ((cur?.v ?? 0) !== expect) return false;
      await fs.mkdir(this.dir, { recursive: true });
      const tmp = this.file(s.b.id) + '.tmp';
      await fs.writeFile(tmp, JSON.stringify(s));
      await fs.rename(tmp, this.file(s.b.id));
      return true;
    };
    const p = this.lock.then(run, run);
    this.lock = p.then(() => undefined, () => undefined);
    return p;
  }
}

// Compare-and-set in one Redis call so two payments at the same second can't overwrite each other.
const CAS = `local cur = redis.call('GET', KEYS[1])
local v = 0
if cur then v = tonumber(cjson.decode(cur)['v']) end
if v ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1`;

class RedisStore implements Store {
  kind = 'redis';
  constructor(private url: string, private token: string) {}
  private async cmd(args: (string | number)[]) {
    const r = await fetch(this.url, { method: 'POST', headers: { Authorization: `Bearer ${this.token}` }, body: JSON.stringify(args) });
    const j = (await r.json()) as { result?: unknown; error?: string };
    if (j.error) throw new Error('Store: ' + j.error);
    return j.result;
  }
  async get(id: string) { const v = (await this.cmd(['GET', 'lc:' + id])) as string | null; return v ? (JSON.parse(v) as Stored) : null; }
  async put(s: Stored, expect: number) { return (await this.cmd(['EVAL', CAS, 1, 'lc:' + s.b.id, expect, JSON.stringify(s)])) === 1; }
}

let store: Store | null = null;
export function getStore(): Store {
  if (store) return store;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) store = new RedisStore(url, token);
  else if (process.env.DATA_DIR) store = new FileStore(process.env.DATA_DIR);
  else store = new MemoryStore();
  return store;
}
export function setStore(s: Store) { store = s; }
export { MemoryStore };
