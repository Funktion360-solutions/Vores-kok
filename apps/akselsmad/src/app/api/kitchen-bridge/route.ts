import { NextResponse } from 'next/server';
import { db } from '@/lib/supabase';
import type { PublicRecipe } from '@/lib/model';
import type { Article } from '@/lib/editorial';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });

function recipeSummary(row: PublicRecipe) {
  return { id: row.id, slug: row.slug, revision: row.published_revision, title: row.content.title, category: row.content.category, description: row.content.description };
}
function recipeDetail(row: PublicRecipe) {
  const c = row.content;
  return { ...recipeSummary(row), cuisine: c.cuisine, servings: c.servings, yield_unit: c.yield_unit, prep_minutes: c.prep_minutes, cook_minutes: c.cook_minutes, difficulty: c.difficulty, tags: c.tags,
    ingredients: c.ingredients.map(i => ({ name: i.name, quantity: i.quantity, unit: i.unit, preparation: i.preparation ?? null })),
    steps: c.steps.map(s => ({ body: s.body, timer_seconds: s.timer_seconds ?? null })) };
}
function articleSummary(row: Article) {
  return { slug: row.slug, kind: row.kind, title: row.content.title, excerpt: row.content.excerpt, category: row.content.category };
}
// Only published projections; do not return drafts, storage paths, source ids or user information.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const ids = q.getAll('id');
  if (ids.length > 1 || (ids.length === 1 && !uuid.test(ids[0] ?? '')) || [...q.keys()].some(k => k !== 'id')) return reply({ error: 'invalid_request' }, 400);
  try {
    const client = await db();
    const now = new Date().toISOString();
    if (ids.length) {
      const { data, error } = await client.from('am_recipes').select('id,slug,content,published_revision,published_at,visible').eq('id', ids[0]!).eq('visible', true).lte('published_at', now).maybeSingle();
      if (error) return reply({ error: 'unavailable' }, 503);
      if (!data) return reply({ error: 'not_found' }, 404);
      return reply({ format: 'akselsmad-recipe-v1', recipe: recipeDetail(data as PublicRecipe) });
    }
    const [recipes, articles] = await Promise.all([
      client.from('am_recipes').select('id,slug,content,published_revision,published_at,visible').eq('visible', true).lte('published_at', now).order('published_at', { ascending: false }).limit(50),
      client.from('am_articles').select('id,slug,kind,content,published_revision,published_at,visible').eq('visible', true).lte('published_at', now).order('published_at', { ascending: false }).limit(50)
    ]);
    if (recipes.error || articles.error) return reply({ error: 'unavailable' }, 503);
    return reply({ format: 'akselsmad-catalog-v1', recipes: (recipes.data as PublicRecipe[]).map(recipeSummary), articles: (articles.data as Article[]).map(articleSummary) });
  } catch { return reply({ error: 'unavailable' }, 503); }
}
