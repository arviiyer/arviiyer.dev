import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE, topicLabel, typeLabel } from '../consts';

// Only published writeups go into the feed, never drafts.
export async function GET(context) {
  const writeups = (await getCollection('writeups')).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf(),
  );
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site,
    items: writeups.map((writeup) => ({
      title: writeup.data.title,
      description: writeup.data.description,
      pubDate: writeup.data.pubDate,
      categories: [typeLabel(writeup.data.type), topicLabel(writeup.data.topic)],
      link: `/writeups/${writeup.id}/`,
    })),
  });
}
