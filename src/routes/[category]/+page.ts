import index from '$lib/data/index.json';
import { categoryToSlug, groupByCategory } from '$lib/utils.js';
import { error } from '@sveltejs/kit';
import type { EntryGenerator } from './$types.js';

export const entries: EntryGenerator = () =>
	[...new Set(index.map((g) => g.category))].map((category) => ({
		category: categoryToSlug(category)
	}));

export function load({ params }: { params: { category: string } }) {
	const allCategories = [...new Set(index.map((g) => g.category))];
	const category = allCategories.find((c) => categoryToSlug(c) === params.category);
	if (!category) error(404, 'Category not found');

	const grouped = groupByCategory(index);
	const subMap = grouped.get(category)!;
	const subcategories = [...subMap.entries()].map(([subcategory, generators]) => ({
		subcategory,
		generators: generators.map((g) => ({
			id: g.id,
			title: g.title,
			category: g.category,
			subcategory: g.subcategory,
			hasVariantSelect: g.hasVariantSelect,
			slug: categoryToSlug(g.category)
		}))
	}));

	return { category, subcategories };
}
