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

// The tools that have a page of their own: src/content/lab/<tool>.md.
export async function getToolPages() {
  const pages = await getCollection('labPages');
  const toolIds = new Set((await getCollection('lab')).map((t) => t.id));

  // A page and its connections may only name tools that exist in lab.yaml.
  for (const page of pages) {
    if (!toolIds.has(page.id)) {
      throw new Error(`src/content/lab/${page.id}.md has no tool "${page.id}" in src/content/lab.yaml.`);
    }
    for (const connection of [...page.data.inputs, ...page.data.outputs]) {
      if (connection.tool && !toolIds.has(connection.tool)) {
        throw new Error(
          `src/content/lab/${page.id}.md connects to "${connection.tool}", which is not in src/content/lab.yaml.`,
        );
      }
    }
  }

  return pages;
}

// The project's own pages for a tool, in the order they are shown.
export function toolLinks(tool: { url: string; docs?: string; source?: string }) {
  return [
    { label: 'Project website', url: tool.url },
    ...(tool.docs ? [{ label: 'Documentation', url: tool.docs }] : []),
    ...(tool.source ? [{ label: 'Source code', url: tool.source }] : []),
  ];
}

// Where a tool's name links to: its own page when it has one, otherwise its card
// on the Lab page.
export function toolHref(id: string, pageIds: string[]): string {
  return pageIds.includes(id) ? `/lab/${id}/` : `/lab/#${id}`;
}
