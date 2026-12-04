import { getCollection } from 'astro:content';
import { LAB_CATEGORIES } from '../consts';

// Tools in category order (detection first), then alphabetically.
export async function getTools() {
  const order = (category: string) => LAB_CATEGORIES.indexOf(category as (typeof LAB_CATEGORIES)[number]);
  const tools = await getCollection('lab');
  return tools.sort(
    (a, b) =>
      order(a.data.category) - order(b.data.category) || a.data.name.localeCompare(b.data.name),
  );
}
