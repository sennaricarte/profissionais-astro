import { getSorted, categoryBySlug } from '../lib/articles';
export async function GET() {
  const all = await getSorted();
  return new Response(JSON.stringify(all.map((a) => ({ s: a.id, t: a.data.title, e: a.data.excerpt, c: categoryBySlug(a.data.category).name }))), { headers: { 'Content-Type': 'application/json' } });
}
