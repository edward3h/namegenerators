<script lang="ts">
	import { base } from '$app/paths';
	let { data } = $props();
</script>

<svelte:head>
	<title>Realm of Plastic — Warhammer Name Generators</title>
</svelte:head>

<h1>Warhammer Name Generators</h1>
<p class="intro">
	Over a hundred name generators for Warhammer Age of Sigmar, Warhammer 40,000, and more.
</p>

<div class="category-grid">
	{#each data.categories as cat}
		<a href="{base}/{cat.slug}" class="category-card">
			<h2>{cat.category}</h2>
			<span class="count">{cat.count} generator{cat.count === 1 ? '' : 's'}</span>
		</a>
	{/each}
</div>

<style>
	h1 {
		font-size: 1.8rem;
		color: #c8a96e;
		margin-bottom: 0.5rem;
	}

	.intro {
		color: #9a8878;
		margin-bottom: 2rem;
		font-size: 1rem;
	}

	.category-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 1rem;
	}

	.category-card {
		display: block;
		background: #211a14;
		border: 1px solid #3a2e1e;
		border-radius: 4px;
		padding: 1.2rem;
		text-decoration: none;
		transition: border-color 0.15s, background 0.15s;
	}

	.category-card:hover {
		border-color: #8b6914;
		background: #2a2016;
		text-decoration: none;
	}

	.category-card h2 {
		font-size: 1.1rem;
		color: #c8a96e;
		margin-bottom: 0.4rem;
	}

	.count {
		font-size: 0.85rem;
		color: #7a6858;
	}
</style>
