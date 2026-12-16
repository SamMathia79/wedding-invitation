import { Guest, WeddingSettings } from './types';

export interface RedisWeddingDoc {
  settings: Partial<WeddingSettings>;
  guests: Guest[];
  updatedAt?: string;
}

const REDIS_DOC_KEY = 'samer_rafca:wedding_db:v1';

export function getUpstashConfig() {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  return {
    url,
    token,
    configured: Boolean(url && token)
  };
}

export function isUpstashConfigured(): boolean {
  return getUpstashConfig().configured;
}

export async function readUpstashDb(): Promise<RedisWeddingDoc | null> {
  const { url, token, configured } = getUpstashConfig();
  if (!configured) return null;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(['GET', REDIS_DOC_KEY]),
      cache: 'no-store'
    });

    if (!res.ok) {
      console.warn(`Upstash Redis GET returned HTTP ${res.status}`);
      return null;
    }

    const data = (await res.json()) as { result?: string | null };
    if (!data.result) {
      return { settings: {}, guests: [] };
    }

    const parsed = JSON.parse(data.result) as RedisWeddingDoc;
    return {
      settings: parsed.settings || {},
      guests: Array.isArray(parsed.guests) ? parsed.guests : [],
      updatedAt: parsed.updatedAt
    };
  } catch (error) {
    console.warn('Upstash Redis read error:', error);
    return null;
  }
}

export async function writeUpstashDb(doc: RedisWeddingDoc): Promise<boolean> {
  const { url, token, configured } = getUpstashConfig();
  if (!configured) return false;

  try {
    const payload: RedisWeddingDoc = {
      settings: doc.settings || {},
      guests: Array.isArray(doc.guests) ? doc.guests : [],
      updatedAt: new Date().toISOString()
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(['SET', REDIS_DOC_KEY, JSON.stringify(payload)]),
      cache: 'no-store'
    });

    return res.ok;
  } catch (error) {
    console.warn('Upstash Redis write error:', error);
    return false;
  }
}
