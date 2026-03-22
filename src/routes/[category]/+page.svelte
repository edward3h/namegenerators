<script lang="ts">
	import { base } from '$app/paths';
	let { data } = $props();
</script>

<svelte:head>
	<title>{data.category} — Realm of Plastic Name Generators</title>
</svelte:head>

<h1>{data.category}</h1>

{#each data.subcategories as { subcategory, generators }}
	<section>
		<h2>{subcategory}</h2>
		<ul class="generator-list">
			{#each generators as gen}
				<li>
					<a href="{base}/{gen.slug}/{gen.id}">{@html gen.title}</a>
				</li>
			{/each}
		</ul>
	</section>
{/each}

<style>
	h1 {
		font-size: 1.8rem;
		color: #c8a96e;
		margin-bottom: 1.5rem;
	}

	section {
		margin-bottom: 2rem;
	}

	h2 {
		font-size: 1.1rem;
		color: #9a8878;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		font-size: 0.85rem;
		border-bottom: 1px solid #3a2e1e;
		padding-bottom: 0.4rem;
		margin-bottom: 0.8rem;
	}

	.generator-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}

	.generator-list a {
		color: #b8a078;
		font-size: 0.95rem;
	}

	.generator-list a:hover {
		color: #e8c98e;
	}
</style>
