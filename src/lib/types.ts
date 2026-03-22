export interface GeneratorOutput {
	label: string;
	branches: string[];
}

export interface GeneratorVariant {
	label: string;
	arrays: Record<string, string[]>;
	outputs: GeneratorOutput[];
}

export interface Generator {
	id: string;
	title: string;
	category: string;
	subcategory: string;
	variants: GeneratorVariant[];
	hasVariantSelect: boolean;
}

export interface GeneratorSummary {
	id: string;
	title: string;
	category: string;
	subcategory: string;
	hasVariantSelect: boolean;
}
