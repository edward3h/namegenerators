<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import index from '$lib/data/index.json';
	import { categoryToSlug } from '$lib/utils.js';
	import { page } from '$app/stores';
	import { base } from '$app/paths';

	let { children } = $props();

	const categories = [...new Set(index.map((g) => g.category))];
	const currentPath = $derived($page.url.pathname);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<div class="layout">
	<header>
		<a href="{base}/" class="site-title">Realm of Plastic — Name Generators</a>
	</header>

	<div class="content">
		<nav class="sidebar">
			<ul>
				{#each categories as category}
					{@const slug = categoryToSlug(category)}
					<li class:active={currentPath.startsWith(base + '/' + slug)}>
						<a href="{base}/{slug}">{category}</a>
					</li>
				{/each}
			</ul>
		</nav>

		<main>
			{@render children()}
		</main>
	</div>

	<footer>
		These name generators were originally created by <em>Realm of Plastic</em>. That site no longer
		exists, so they have been recovered and preserved here.
	</footer>
</div>

<style>
	:global(*) {
		box-sizing: border-box;
		margin: 0;
		padding: 0;
	}

	:global(body) {
		font-family: Georgia, 'Times New Roman', serif;
		background: #1a1614;
		color: #e8ddd0;
		min-height: 100vh;
	}

	:global(a) {
		color: #c8a96e;
		text-decoration: none;
	}

	:global(a:hover) {
		color: #e8c98e;
		text-decoration: underline;
	}

	.layout {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
	}

	header {
		background: #0d0b0a;
		border-bottom: 2px solid #8b6914;
		padding: 1rem 1.5rem;
	}

	.site-title {
		font-size: 1.3rem;
		font-weight: bold;
		color: #c8a96e;
		letter-spacing: 0.05em;
		text-decoration: none;
	}

	.site-title:hover {
		color: #e8c98e;
		text-decoration: none;
	}

	.content {
		display: flex;
		flex: 1;
	}

	.sidebar {
		width: 220px;
		flex-shrink: 0;
		background: #120f0e;
		border-right: 1px solid #3a2e1e;
		padding: 1.5rem 0;
	}

	.sidebar ul {
		list-style: none;
	}

	.sidebar li a {
		display: block;
		padding: 0.5rem 1.2rem;
		color: #b0977a;
		font-size: 0.9rem;
		transition: background 0.1s, color 0.1s;
	}

	.sidebar li a:hover,
	.sidebar li.active a {
		background: #2a1f12;
		color: #e8c98e;
		text-decoration: none;
	}

	.sidebar li.active a {
		border-left: 3px solid #8b6914;
		padding-left: calc(1.2rem - 3px);
	}

	main {
		flex: 1;
		padding: 2rem;
		max-width: 900px;
	}

	footer {
		border-top: 1px solid #3a2e1e;
		padding: 1rem 1.5rem;
		font-size: 0.8rem;
		color: #6a5848;
		text-align: center;
	}

	@media (max-width: 600px) {
		.content {
			flex-direction: column;
		}

		.sidebar {
			width: 100%;
			border-right: none;
			border-bottom: 1px solid #3a2e1e;
			padding: 0.5rem 0;
		}

		.sidebar ul {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem;
			padding: 0.5rem;
		}

		.sidebar li a {
			padding: 0.3rem 0.7rem;
			border: 1px solid #3a2e1e;
			border-radius: 3px;
		}

		.sidebar li.active a {
			border-left: 1px solid #3a2e1e;
			border-color: #8b6914;
			padding-left: 0.7rem;
		}

		main {
			padding: 1rem;
		}
	}
</style>
