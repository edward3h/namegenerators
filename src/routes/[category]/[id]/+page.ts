import index from '$lib/data/index.json';
import { categoryToSlug } from '$lib/utils.js';
import { error } from '@sveltejs/kit';
import type { EntryGenerator } from './$types.js';
import type { Generator } from '$lib/types.js';

export const entries: EntryGenerator = () =>
	index.map((g) => ({
		category: categoryToSlug(g.category),
		id: g.id
	}));

export async function load({ params }: { params: { category: string; id: string } }) {
	const summary = index.find(
		(g) => g.id === params.id && categoryToSlug(g.category) === params.category
	);
	if (!summary) error(404, 'Generator not found');

	const module = await import(`../../../lib/data/generators/${params.id}.json`);
	const generator: Generator = module.default;

	return { generator };
}
