import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { LAB_CATEGORIES, TOPICS, TYPES } from './consts';

const typeSlugs = TYPES.map((t) => t.slug) as [string, ...string[]];
const topicSlugs = TOPICS.map((t) => t.slug) as [string, ...string[]];

// Front matter every writeup must have. A typo or a missing field fails the build.
const writeup = z.object({
  title: z.string().max(90),
  description: z.string().max(200),
  pubDate: z.coerce.date(),
  updatedDate: z.coerce.date().optional(),
  // The format (guide, detection, analysis, reference) and the subject.
  type: z.enum(typeSlugs),
  topic: z.enum(topicSlugs),
  tags: z.array(z.string()).default([]),
  // Lab tools the writeup covers, by their key in src/content/lab.yaml.
  // The Lab page links each tool to the writeups that list it.
  tools: z.array(z.string()).default([]),
  featured: z.boolean().default(false),
});

// Published writeups: committed to git and deployed. A writeup is one file
// (my-writeup.md), or a folder when it has diagrams or screenshots
// (my-writeup/index.md with the images next to it).
const writeups = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/writeups' }),
  schema: writeup,
});

// Drafts: gitignored, so they can't be deployed. Shown in `npm run dev` only.
const drafts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './drafts' }),
  schema: writeup,
});

// The tools behind the lab, one entry per tool in src/content/lab.yaml.
const lab = defineCollection({
  loader: file('./src/content/lab.yaml'),
  schema: z.object({
    name: z.string(),
    category: z.enum(LAB_CATEGORIES),
    use: z.string().max(140),
    url: z.url(),
  }),
});

export const collections = { writeups, drafts, lab };
