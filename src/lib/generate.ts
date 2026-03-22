import type { GeneratorVariant } from './types.js';

export function generate(variant: GeneratorVariant): Record<string, string> {
	const result: Record<string, string> = {};
	for (const output of variant.outputs) {
		const template = output.branches[Math.floor(Math.random() * output.branches.length)];
		result[output.label] = template.replace(/\{(\w+)\}/g, (_, key) => {
			const arr = variant.arrays[key];
			return arr[Math.floor(Math.random() * arr.length)];
		});
	}
	return result;
}
