import { dayNum, toDate } from './date';
import { selectPosts, type PostFilter } from './posts';
import { SOON } from './stages';
import type { Posting } from '../types';

export const facets = ['high', 'new', 'intern', 'public'] as const;
export type Facet = typeof facets[number];
export const scopes = ['all', 'fresh', 'soon', 'saved'] as const;
export type Scope = typeof scopes[number];
export interface Search {
  q: string;
  scope: Scope;
  filters: Facet[];
  day: number | null;
}
export const initial: Search = { q: '', scope: 'all', filters: [], day: null };

export function parseSearch(hash: string): Search {
  const params = new URLSearchParams(hash.slice(1));
  const scope = scopes.find(s => s === params.get('view')) ?? 'all';
  const day = params.get('day');
  return {
    scope,
    q: params.get('q') ?? '',
    filters: facets.filter(f => params.getAll('filter').includes(f)),
    day: day && /^\d{4,5}$/.test(day) ? Number(day) : null,
  };
}

export function searchHash(search: Search) {
  const params = new URLSearchParams();
  if (search.q) params.set('q', search.q);
  if (search.scope !== 'all') params.set('view', search.scope);
  if (search.day !== null) params.set('day', String(search.day));
  for (const filter of search.filters) params.append('filter', filter);
  return params.toString();
}

export function explore(posts: Posting[], search: Search, saved: Set<string>, now: Date) {
  const { q, scope, filters, day } = search;
  const base: PostFilter = scope === 'fresh' ? 'fresh' : 'all';
  let list = selectPosts(posts, base, q, now);
  for (const f of filters) list = selectPosts(list, f, '', now);
  if (scope === 'saved') list = list.filter(p => saved.has(p.id));
  if (scope === 'soon' || day !== null) {
    const today = dayNum(now);
    list = list.filter(p => {
      const date = toDate(p.deadline);
      if (!date) return false;
      const n = dayNum(date);
      return (scope !== 'soon' || n <= today + SOON) && (day === null || n === day);
    });
  }
  return list;
}
