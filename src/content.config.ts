import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const articles = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/articles' }),
  schema: z.object({
    title: z.string(),
    excerpt: z.string(),
    featuredImage: z.string(),
    category: z.string(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    content: z.string(),
    // Opcionais para ajuste editorial sem mexer no texto:
    seoTitle: z.string().max(70).optional(),
    seoDescription: z.string().max(170).optional(),
    noindex: z.boolean().default(false),
    coverCredit: z.object({ photographer: z.string(), photographerUrl: z.string().optional(), source: z.string(), url: z.string() }).optional(),
  }),
});

export const collections = { articles };
