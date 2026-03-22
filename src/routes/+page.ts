import index from '$lib/data/index.json';
import { categoryToSlug, groupByCategory } from '$lib/utils.js';

export function load() {
	const grouped = groupByCategory(index);
	const categories = [...grouped.entries()].map(([category, subMap]) => ({
		category,
		slug: categoryToSlug(category),
		count: [...subMap.values()].reduce((sum, arr) => sum + arr.length, 0)
	}));
	return { categories };
}
