<script lang="ts">
	import { generate } from '$lib/generate.js';
	import { categoryToSlug } from '$lib/utils.js';
	import type { GeneratorVariant } from '$lib/types.js';
	import { base } from '$app/paths';

	let { data } = $props();

	let selectedVariantIndex = $state(0);
	let results = $state<Record<string, string>>({});
	let copied = $state(false);

	const currentVariant = $derived<GeneratorVariant>(data.generator.variants[selectedVariantIndex]);

	function generateName() {
		results = generate(currentVariant);
		copied = false;
	}

	function selectVariant(index: number) {
		selectedVariantIndex = index;
		generateName();
	}

	function copyToClipboard() {
		const text = Object.values(results).join('\n');
		navigator.clipboard.writeText(text).then(() => {
			copied = true;
			setTimeout(() => (copied = false), 2000);
		});
	}

	const plainTitle = $derived(data.generator.title.replace(/&amp;/g, '&').replace(/&[a-z]+;/g, ''));

	// Auto-generate on load
	$effect(() => {
		generateName();
	});
</script>

<svelte:head>
	<title>{plainTitle} — Realm of Plastic</title>
</svelte:head>

<nav class="breadcrumb">
	<a href="{base}/{categoryToSlug(data.generator.category)}">{data.generator.category}</a>
	<span>›</span>
	<span>{data.generator.subcategory}</span>
</nav>

<h1>{@html data.generator.title}</h1>

{#if data.generator.variants.length > 1}
	<div class="variants">
		{#if data.generator.hasVariantSelect}
			<label for="variant-select">Variant:</label>
			<select
				id="variant-select"
				onchange={(e) => selectVariant(Number((e.target as HTMLSelectElement).value))}
			>
				{#each data.generator.variants as variant, i}
					<option value={i}>{variant.label}</option>
				{/each}
			</select>
		{:else}
			<div class="variant-buttons">
				{#each data.generator.variants as variant, i}
					<button
						class="variant-btn"
						class:active={selectedVariantIndex === i}
						onclick={() => selectVariant(i)}
					>
						{variant.label}
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}

<button class="generate-btn" onclick={generateName}>Generate name</button>

{#if Object.keys(results).length > 0}
	<div class="results">
		{#each Object.entries(results) as [label, value]}
			<div class="result-row">
				<span class="result-label">{label}</span>
				<span class="result-value">{value}</span>
			</div>
		{/each}
		<button class="copy-btn" onclick={copyToClipboard}>
			{copied ? 'Copied!' : 'Copy to clipboard'}
		</button>
	</div>
{/if}

<style>
	.breadcrumb {
		font-size: 0.85rem;
		color: #7a6858;
		margin-bottom: 1rem;
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}

	.breadcrumb a {
		color: #9a8878;
	}

	h1 {
		font-size: 1.6rem;
		color: #c8a96e;
		margin-bottom: 1.5rem;
		line-height: 1.3;
	}

	.variants {
		margin-bottom: 1.2rem;
	}

	label {
		color: #9a8878;
		font-size: 0.9rem;
		margin-right: 0.5rem;
	}

	select {
		background: #211a14;
		border: 1px solid #5a4830;
		color: #e8ddd0;
		padding: 0.4rem 0.7rem;
		border-radius: 3px;
		font-size: 0.9rem;
		cursor: pointer;
	}

	.variant-buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.variant-btn {
		background: #211a14;
		border: 1px solid #5a4830;
		color: #b0977a;
		padding: 0.4rem 0.9rem;
		border-radius: 3px;
		cursor: pointer;
		font-size: 0.9rem;
		transition: background 0.1s, border-color 0.1s, color 0.1s;
	}

	.variant-btn:hover {
		background: #2a2016;
		border-color: #8b6914;
		color: #e8c98e;
	}

	.variant-btn.active {
		background: #2a2016;
		border-color: #8b6914;
		color: #e8c98e;
	}

	.generate-btn {
		background: #8b6914;
		border: none;
		color: #fff8ec;
		padding: 0.75rem 1.8rem;
		border-radius: 4px;
		font-size: 1.05rem;
		cursor: pointer;
		font-family: inherit;
		transition: background 0.15s;
		display: block;
		margin-bottom: 1.5rem;
	}

	.generate-btn:hover {
		background: #a07820;
	}

	.results {
		background: #211a14;
		border: 1px solid #3a2e1e;
		border-radius: 4px;
		padding: 1.2rem 1.4rem;
		max-width: 500px;
	}

	.result-row {
		margin-bottom: 0.7rem;
	}

	.result-label {
		display: block;
		font-size: 0.75rem;
		color: #7a6858;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		margin-bottom: 0.15rem;
	}

	.result-value {
		font-size: 1.4rem;
		color: #e8ddd0;
		font-style: italic;
	}

	.copy-btn {
		margin-top: 0.8rem;
		background: transparent;
		border: 1px solid #5a4830;
		color: #9a8878;
		padding: 0.3rem 0.8rem;
		border-radius: 3px;
		font-size: 0.8rem;
		cursor: pointer;
		transition: border-color 0.1s, color 0.1s;
	}

	.copy-btn:hover {
		border-color: #8b6914;
		color: #c8a96e;
	}
</style>
