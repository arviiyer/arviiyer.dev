import { getCollection } from 'astro:content';

// Drafts are visible in `npm run dev`, or in a local build run with SHOW_DRAFTS=1.
// The deploy workflow never has them: drafts/ is gitignored.
const showDrafts = import.meta.env.DEV || process.env.SHOW_DRAFTS === '1';

export async function getWriteups() {
  const published = (await getCollection('writeups')).map((a) => ({ ...a, isDraft: false }));
  const drafts = showDrafts
    ? (await getCollection('drafts')).map((a) => ({ ...a, isDraft: true }))
    : [];
  const all = [...published, ...drafts];

  // A writeup may only reference tools that exist on the Lab page.
  const toolIds = new Set((await getCollection('lab')).map((t) => t.id));
  for (const writeup of all) {
    for (const tool of writeup.data.tools) {
      if (!toolIds.has(tool)) {
        throw new Error(
          `Writeup "${writeup.id}" lists the tool "${tool}", which is not in src/content/lab.yaml.`,
        );
      }
    }
  }

  return all.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export type Writeup = Awaited<ReturnType<typeof getWriteups>>[number];

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
