export function categoryToSlug(category: string): string {
	return category
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export function groupByCategory<T extends { category: string; subcategory: string }>(
	items: T[]
): Map<string, Map<string, T[]>> {
	const result = new Map<string, Map<string, T[]>>();
	for (const item of items) {
		if (!result.has(item.category)) {
			result.set(item.category, new Map());
		}
		const subMap = result.get(item.category)!;
		if (!subMap.has(item.subcategory)) {
			subMap.set(item.subcategory, []);
		}
		subMap.get(item.subcategory)!.push(item);
	}
	return result;
}
