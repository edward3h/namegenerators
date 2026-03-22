#!/usr/bin/env node
// Extract name generators from archived HTML files into JSON data files.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ARCHIVE_ROOT = join(__dirname, '..', 'archive', 'realmofplastic');
const OUTPUT_DIR = join(__dirname, '..', 'src', 'lib', 'data', 'generators');
const INDEX_PATH = join(__dirname, '..', 'src', 'lib', 'data', 'index.json');

mkdirSync(OUTPUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Walk directory tree, yield file paths matching predicate. */
function* walk(dir, predicate) {
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		const stat = statSync(full);
		if (stat.isDirectory()) {
			yield* walk(full, predicate);
		} else if (predicate(full)) {
			yield full;
		}
	}
}

/**
 * Extract the body of a JS function (everything between the first { and its
 * matching }), starting the search at `searchFrom`.
 */
function extractFunctionBody(code, searchFrom) {
	let braceCount = 0;
	let inString = false;
	let stringChar = '';
	let bodyStart = -1;

	for (let i = searchFrom; i < code.length; i++) {
		const ch = code[i];

		if (inString) {
			if (ch === stringChar && code[i - 1] !== '\\') inString = false;
			continue;
		}

		// Skip // line comments (handles T'au-style quotes in comments)
		if (ch === '/' && i + 1 < code.length && code[i + 1] === '/') {
			while (i < code.length && code[i] !== '\n') i++;
			continue;
		}

		if (ch === '"' || ch === "'") {
			inString = true;
			stringChar = ch;
			continue;
		}

		if (ch === '{') {
			if (bodyStart === -1) bodyStart = i;
			braceCount++;
		} else if (ch === '}') {
			braceCount--;
			if (braceCount === 0 && bodyStart !== -1) {
				return code.slice(bodyStart + 1, i);
			}
		}
	}
	return null;
}

/**
 * Parse JS array literal `[...]` into an array of strings.
 * Correctly handles empty strings like [""].
 */
function parseJSArray(src) {
	const start = src.indexOf('[');
	const end = src.lastIndexOf(']');
	if (start === -1 || end === -1) return [];

	const inner = src.slice(start + 1, end);
	const items = [];
	let current = '';
	let inStr = false;
	let strChar = '';
	let sawString = false;

	for (let i = 0; i < inner.length; i++) {
		const ch = inner[i];
		if (inStr) {
			if (ch === '\\' && i + 1 < inner.length) {
				current += inner[i + 1];
				i++;
			} else if (ch === strChar) {
				inStr = false;
			} else {
				current += ch;
			}
		} else {
			if (ch === '"' || ch === "'") {
				inStr = true;
				strChar = ch;
				sawString = true;
			} else if (ch === ',') {
				if (sawString) {
					items.push(current);
					current = '';
					sawString = false;
				}
			}
		}
	}
	// Push the final item (including empty strings)
	if (sawString) items.push(current);

	return items;
}

/**
 * Parse all `var nameX = [...]` and `var titleX = [...]` declarations in
 * a block of JavaScript code. Returns a map of varName → string[].
 */
function parseArrayDeclarations(code) {
	const arrays = {};
	const re = /var\s+((?:name|title)\w*)\s*=\s*(\[[^\]]*\])/gs;
	let m;
	while ((m = re.exec(code)) !== null) {
		const varName = m[1];
		const arrSrc = m[2];
		arrays[varName] = parseJSArray(arrSrc);
	}
	return arrays;
}

/**
 * Substitute intermediate variable aliases in an expression before template conversion.
 * Handles patterns like: var firstname = name2[randomNumber2]; ... firstname + " " + lastname
 */
function resolveAliases(expr, body) {
	const assignRe = /var\s+(\w+)\s*=\s*([^;\n]+)/g;
	const aliases = {};
	let m;
	while ((m = assignRe.exec(body)) !== null) {
		const v = m[1];
		if (
			v === 'name' ||
			v === 'title' ||
			/^randomNumber/.test(v) ||
			/^name\d+$/.test(v) ||
			/^title\d+$/.test(v)
		)
			continue;
		aliases[v] = m[2].trim();
	}
	for (let i = 0; i < 3; i++) {
		const next = Object.entries(aliases).reduce(
			(e, [v, sub]) => e.replace(new RegExp(`\\b${v}\\b(?!\\[)`, 'g'), sub),
			expr
		);
		if (next === expr) break;
		expr = next;
	}
	return expr;
}

/**
 * Convert a JS concatenation expression into a template string.
 * e.g. `name1[randomNumber1] + " " + name2[randomNumber2]` → `{name1} {name2}`
 */
function exprToTemplate(expr) {
	let result = '';
	const tokenRe = /(\w+)\[randomNumber\w+\]|"([^"]*)"|'([^']*)'/g;
	let m;
	while ((m = tokenRe.exec(expr)) !== null) {
		if (m[1]) {
			result += `{${m[1]}}`;
		} else if (m[2] !== undefined) {
			result += m[2];
		} else if (m[3] !== undefined) {
			result += m[3];
		}
	}
	return result;
}

/**
 * Find `var varName = expr;` in a code block and return the expression string.
 * Tries both `varName` and `varNameopt` (a common alternative pattern).
 */
function extractVarExpr(code, varName) {
	// Try the direct name first
	const re = new RegExp(`var\\s+${varName}\\s*=\\s*([^;\n]+)`);
	const m = code.match(re);
	if (m) return m[1].trim();

	// Try the "opt" variant: var nameopt = ...; var name = nameopt;
	const optRe = new RegExp(`var\\s+${varName}opt\\s*=\\s*([^;\n]+)`);
	const optM = code.match(optRe);
	if (optM) return optM[1].trim();

	return null;
}

/**
 * Given a function body, extract the name formula branches and title formula
 * branches (if any). Returns { nameBranches, titleBranches, arrays }.
 */
function extractFormulas(body) {
	const arrays = parseArrayDeclarations(body);

	// Detect whether name0 is a branch-selector (sequential numeric strings)
	// AND whether there are actually if (randomNumber0 == N) blocks
	const name0 = arrays['name0'];
	const hasBranchBlocks = /if\s*\(\s*randomNumber0\s*==\s*0\s*\)/.test(body);
	const isBranchSelector =
		hasBranchBlocks &&
		name0 &&
		name0.length > 0 &&
		name0.every((v, i) => v.trim() === String(i));

	let nameBranches = [];
	let titleBranches = [];

	if (isBranchSelector) {
		const branchCount = name0.length;
		for (let n = 0; n < branchCount; n++) {
			// Find `if (randomNumber0 == N)` block
			const ifRe = new RegExp(
				`if\\s*\\(\\s*randomNumber0\\s*==\\s*${n}\\s*\\)\\s*\\{([^}]*)\\}`,
				's'
			);
			const ifMatch = body.match(ifRe);
			if (!ifMatch) continue;

			const block = ifMatch[1];
			const nameExpr = extractVarExpr(block, 'name');
			const titleExpr = extractVarExpr(block, 'title');

			if (nameExpr) nameBranches.push(exprToTemplate(resolveAliases(nameExpr, block)));
			if (titleExpr) titleBranches.push(exprToTemplate(resolveAliases(titleExpr, block)));
		}

		// If branches found name formulas but not title formulas, check for
		// title branches using a separate randomNumber (common pattern)
		if (titleBranches.length === 0) {
			const titleBranchCount = (() => {
				for (let key of Object.keys(arrays)) {
					if (key.startsWith('title0')) {
						const arr = arrays[key];
						if (arr && arr.every((v, i) => v.trim() === String(i))) return arr.length;
					}
				}
				return 0;
			})();

			for (let n = 0; n < titleBranchCount; n++) {
				const ifRe = new RegExp(
					`if\\s*\\(\\s*randomNumber10\\s*==\\s*${n}\\s*\\)\\s*\\{([^}]*)\\}`,
					's'
				);
				const ifMatch = body.match(ifRe);
				if (!ifMatch) continue;
				const titleExpr = extractVarExpr(ifMatch[1], 'title');
				if (titleExpr) titleBranches.push(exprToTemplate(resolveAliases(titleExpr, ifMatch[1])));
			}
		}

		// Remove branch-selector arrays from output
		delete arrays['name0'];
		const title0 = arrays['title0'];
		if (title0 && title0.every((v, i) => v.trim() === String(i))) {
			delete arrays['title0'];
		}
	} else {
		// Linear pattern: single var name = expr; possibly var title = expr;
		const nameExpr = extractVarExpr(body, 'name');
		const titleExpr = extractVarExpr(body, 'title');
		if (nameExpr) nameBranches = [exprToTemplate(resolveAliases(nameExpr, body))];
		if (titleExpr) titleBranches = [exprToTemplate(resolveAliases(titleExpr, body))];
	}

	return { nameBranches, titleBranches, arrays };
}

// ---------------------------------------------------------------------------
// Category detection
// ---------------------------------------------------------------------------

function detectCategory(archivePath) {
	const parts = archivePath.split('/');
	const section = parts[0];
	const slug = parts[1] || '';

	if (section === 'hobby-blog') {
		if (slug.startsWith('army-') || slug.startsWith('warhammer-name-generator')) {
			return { category: 'Age of Sigmar', subcategory: 'Army Generators' };
		}
		if (slug.startsWith('character-name-generator')) {
			return { category: 'Age of Sigmar', subcategory: 'Character Generators' };
		}
		if (slug.startsWith('food-drink')) {
			return { category: 'Age of Sigmar', subcategory: 'Other Generators' };
		}
		return { category: 'Age of Sigmar', subcategory: 'Other Generators' };
	}

	if (section === 'warhammer-40k-blog') {
		if (slug.startsWith('necromunda-')) {
			if (slug.includes('-gang-')) {
				return { category: 'Necromunda', subcategory: 'Gang Generators' };
			}
			return { category: 'Necromunda', subcategory: 'Character Generators' };
		}
		if (slug.includes('-army-') || slug.includes('-hive-fleet-')) {
			return { category: 'Warhammer 40,000', subcategory: 'Army Generators' };
		}
		if (slug === 'cult-name-generator') {
			return { category: 'Warhammer 40,000', subcategory: 'Other Generators' };
		}
		return { category: 'Warhammer 40,000', subcategory: 'Character Generators' };
	}

	if (section === 'warhammer') {
		if (slug.startsWith('blood-bowl')) {
			return { category: 'Blood Bowl', subcategory: 'Team Generators' };
		}
		if (slug.startsWith('lord-of-the-rings')) {
			return { category: 'Lord of the Rings', subcategory: 'Character Generators' };
		}
		if (slug.startsWith('warhammer-fantasy')) {
			return { category: 'Warhammer Fantasy', subcategory: 'Character Generators' };
		}
		if (slug.includes('stronghold')) {
			return { category: 'Age of Sigmar', subcategory: 'Other Generators' };
		}
		return { category: 'Age of Sigmar', subcategory: 'Other Generators' };
	}

	return { category: 'Other', subcategory: 'Other Generators' };
}

/**
 * Convert a generator function name suffix to a human-readable variant label.
 */
function functionToVariantLabel(fnName) {
	const suffix = fnName.replace(/^generator_/, '');
	const map = {
		m: 'Male',
		f: 'Female',
		m_aq: 'Male (Aqshy)',
		m_ulg: 'Male (Ulgu)',
		m_ghur: 'Male (Ghur)',
		m_hysh: 'Male (Hysh)',
		f_aq: 'Female (Aqshy)',
		f_ulg: 'Female (Ulgu)',
		f_ghur: 'Female (Ghur)',
		f_hysh: 'Female (Hysh)'
	};
	return map[suffix] || suffix;
}

// ---------------------------------------------------------------------------
// Title extraction from HTML
// ---------------------------------------------------------------------------

function extractTitle(html) {
	const headlineMeta = html.match(/<meta[^>]+itemprop="headline"[^>]+content="([^"]+)"/i);
	if (headlineMeta) return headlineMeta[1].trim();

	const titleTag = html.match(/<title>([^<]+)<\/title>/i);
	if (titleTag) {
		return titleTag[1].replace(/\s*[–—-]\s*Realm of Plastic\s*$/i, '').trim();
	}

	return '';
}

// ---------------------------------------------------------------------------
// Dropdown variant extraction
// ---------------------------------------------------------------------------

/**
 * Find the end position (index after closing brace) of a { } block
 * starting from `searchFrom` in `code`.
 */
function findBodyEnd(code, searchFrom) {
	let braceCount = 0;
	let started = false;
	for (let i = searchFrom; i < code.length; i++) {
		if (code[i] === '{') {
			braceCount++;
			started = true;
		} else if (code[i] === '}') {
			braceCount--;
			if (started && braceCount === 0) return i + 1;
		}
	}
	return code.length;
}

/**
 * Extract variants from a dropdown-switched generator (generateData pattern).
 * Handles three sub-patterns:
 * - Self-contained cases (Blood Bowl): each case has its own arrays + formula
 * - Alias cases (Tau): cases set alias vars; shared formula section after
 * - Direct-array cases (Stronghold): cases set nameX directly; shared branching formula after
 */
function extractDropdownVariants(allCode, genDataStart) {
	const globalArrays = parseArrayDeclarations(allCode);
	const body = extractFunctionBody(allCode, genDataStart);
	if (!body) return [];

	// Find menu variable name (faction_menu, menu, etc.)
	const menuVarMatch = allCode.match(/var\s+(\w+)\s*=\s*document\.getElementById\s*\(\s*["'][^"']+["']\s*\)/);
	const menuVar = menuVarMatch ? menuVarMatch[1] : 'faction_menu';

	// Get option labels from HTML select element
	const optionLabels = {};
	const optRe = /<option[^>]+value="(\w+)"[^>]*>([^<]+)<\/option>/g;
	let om;
	while ((om = optRe.exec(allCode)) !== null) {
		if (om[1] !== '0') optionLabels[om[1]] = om[2].trim();
	}

	// Find all case blocks with their positions
	const caseRe = new RegExp(
		`(?:else\\s+)?if\\s*\\(\\s*${menuVar}\\.value\\s*==\\s*'(\\w+)'\\s*\\)\\s*\\{`,
		'g'
	);
	const cases = [];
	let cm;
	while ((cm = caseRe.exec(body)) !== null) {
		const braceStart = cm.index + cm[0].length - 1;
		const bodyEnd = findBodyEnd(body, braceStart);
		cases.push({
			value: cm[1],
			braceStart,
			bodyEnd,
			caseBody: body.slice(braceStart + 1, bodyEnd - 1),
			label: optionLabels[cm[1]] || `Option ${cm[1]}`
		});
	}

	if (cases.length === 0) return [];

	// Detect which sub-pattern we have:
	// If the first case body contains `var name =` or `var nameopt =`, it's self-contained.
	const firstCaseHasFormula = /var\s+(?:name|nameopt)\s*=/.test(cases[0].caseBody);

	if (firstCaseHasFormula) {
		// Sub-pattern: Self-contained cases (Blood Bowl)
		return cases
			.map((c) => {
				const { nameBranches, titleBranches, arrays } = extractFormulas(c.caseBody);
				const outputs = [];
				if (nameBranches.length > 0) outputs.push({ label: 'Name', branches: nameBranches });
				if (titleBranches.length > 0) outputs.push({ label: 'Title', branches: titleBranches });
				if (outputs.length === 0) return null;
				return { label: c.label, arrays, outputs };
			})
			.filter(Boolean);
	}

	// Sub-patterns: Alias (Tau) or Direct-array (Stronghold)
	// Shared section = everything after the last case block
	const lastCaseEnd = cases[cases.length - 1].bodyEnd;
	const sharedSection = body.slice(lastCaseEnd);

	// Extract branching formulas from shared section
	const { nameBranches: sharedNameBranches, titleBranches: sharedTitleBranches } =
		extractFormulas(sharedSection);

	// Check for Tau-style named output variables in shared section
	const tauPatterns = [
		{ re: /var\s+short_name\s*=\s*([^;]+);/g, label: 'Short Name' },
		{ re: /var\s+title\s*=\s*([^;]+);/g, label: 'Title' },
		{ re: /var\s+long_name_tau\s*=\s*([^;]+);/g, label: "Name (T'au Lexicon)" },
		{ re: /var\s+long_name_eng\s*=\s*([^;]+);/g, label: 'Name (Translation)' }
	];

	const sharedTauFormulas = [];
	for (const { re, label } of tauPatterns) {
		const allMatches = [...sharedSection.matchAll(new RegExp(re.source, 'g'))];
		if (allMatches.length > 0) {
			const expr = allMatches[allMatches.length - 1][1].trim();
			const template = exprToTemplate(expr);
			if (template) sharedTauFormulas.push({ label, branches: [template] });
		}
	}

	const variants = [];

	for (const c of cases) {
		// Parse arrays defined directly in the case body (Stronghold pattern)
		const caseDirectArrays = parseArrayDeclarations(c.caseBody);

		// Parse alias assignments (Tau pattern): var short_name1 = name9;
		const aliasRe = /var\s+(\w+)\s*=\s*(name\d+|title\d+|"[^"]*"|'[^']*')\s*;/g;
		const aliases = {};
		let am;
		while ((am = aliasRe.exec(c.caseBody)) !== null) {
			const aliasName = am[1];
			const aliasValue = am[2];
			if (aliasValue.startsWith('name') || aliasValue.startsWith('title')) {
				aliases[aliasName] = globalArrays[aliasValue] || caseDirectArrays[aliasValue] || [];
			} else {
				aliases[aliasName] = [aliasValue.replace(/^["']|["']$/g, '')];
			}
		}

		// Merge all arrays: global + case-direct + aliases
		const variantArrays = { ...globalArrays, ...caseDirectArrays, ...aliases };

		// Build outputs: Tau-style named outputs take priority, then name/title branches
		let outputs = [];
		if (sharedTauFormulas.length > 0) {
			outputs = sharedTauFormulas.map((f) => ({ ...f }));
		} else {
			if (sharedNameBranches.length > 0) {
				outputs.push({ label: 'Name', branches: sharedNameBranches });
			}
			if (sharedTitleBranches.length > 0) {
				outputs.push({ label: 'Title', branches: sharedTitleBranches });
			}
		}

		if (outputs.length === 0) continue;

		// Only include arrays actually referenced in outputs
		const usedKeys = new Set();
		for (const out of outputs) {
			for (const branch of out.branches) {
				const tokens = branch.match(/\{(\w+)\}/g) || [];
				for (const t of tokens) usedKeys.add(t.slice(1, -1));
			}
		}
		const cleanArrays = {};
		for (const key of usedKeys) {
			if (variantArrays[key] !== undefined) cleanArrays[key] = variantArrays[key];
		}

		variants.push({ label: c.label, arrays: cleanArrays, outputs });
	}

	return variants;
}

// ---------------------------------------------------------------------------
// Runtime (for validation)
// ---------------------------------------------------------------------------

function generateSample(variant) {
	const result = {};
	for (const output of variant.outputs) {
		if (output.branches.length === 0) {
			result[output.label] = '';
			continue;
		}
		const template = output.branches[Math.floor(Math.random() * output.branches.length)];
		result[output.label] = template.replace(/\{(\w+)\}/g, (_, key) => {
			const arr = variant.arrays[key];
			if (!arr || arr.length === 0) return `{${key}}`;
			return arr[Math.floor(Math.random() * arr.length)];
		});
	}
	return result;
}

function validateVariant(variant) {
	const errors = [];
	for (const output of variant.outputs) {
		for (const branch of output.branches) {
			const tokens = branch.match(/\{(\w+)\}/g) || [];
			for (const token of tokens) {
				const key = token.slice(1, -1);
				if (!variant.arrays[key] || variant.arrays[key].length === 0) {
					errors.push(`Unresolved token ${token} in branch: ${branch}`);
				}
			}
		}
	}
	for (let i = 0; i < 10; i++) {
		const sample = generateSample(variant);
		for (const [label, value] of Object.entries(sample)) {
			if (/\{[^}]+\}/.test(value)) {
				errors.push(`Unresolved token in ${label}: "${value}"`);
			}
		}
	}
	return errors;
}

// ---------------------------------------------------------------------------
// Main extraction logic
// ---------------------------------------------------------------------------

function extractVariants(html) {
	const scripts = [];
	const scriptRe = /<script[^>]*>([\s\S]*?)<\/script>/gi;
	let sm;
	while ((sm = scriptRe.exec(html)) !== null) {
		scripts.push(sm[1]);
	}
	const allCode = scripts.join('\n');

	// Find all generator functions (allow optional parameters like `event`)
	const fnRe = /function\s+(generator_\w+|generateData)\s*\([^)]*\)/g;
	const functions = [];
	let fm;
	while ((fm = fnRe.exec(allCode)) !== null) {
		functions.push({ name: fm[1], start: fm.index });
	}

	if (functions.length === 0) return [];

	// Check for dropdown-switched (generateData) pattern
	const genDataFn = functions.find((f) => f.name === 'generateData');
	if (genDataFn) {
		return extractDropdownVariants(allCode, genDataFn.start);
	}

	// Standard: extract each function as a variant
	const variants = [];
	for (const fn of functions) {
		const body = extractFunctionBody(allCode, fn.start);
		if (!body) continue;

		const { nameBranches, titleBranches, arrays } = extractFormulas(body);

		const outputs = [];
		if (nameBranches.length > 0) {
			outputs.push({ label: 'Name', branches: nameBranches });
		}
		if (titleBranches.length > 0) {
			outputs.push({ label: 'Title', branches: titleBranches });
		}

		if (outputs.length === 0) continue;

		variants.push({
			label: functionToVariantLabel(fn.name),
			arrays,
			outputs
		});
	}

	return variants;
}

// ---------------------------------------------------------------------------
// Slug utilities
// ---------------------------------------------------------------------------

function pathToSlug(archivePath) {
	const parts = archivePath.split('/');
	return parts[parts.length - 1];
}

// ---------------------------------------------------------------------------
// Process all files
// ---------------------------------------------------------------------------

const manifest = [];
let successCount = 0;
let errorCount = 0;

for (const htmlPath of walk(ARCHIVE_ROOT, (f) => f.endsWith('/index.html'))) {
	const rel = htmlPath.slice(ARCHIVE_ROOT.length + 1);
	const parts = rel.split('/');

	if (parts.length < 3) continue;
	if (parts.some((p) => p.includes('__q'))) continue;
	if (parts[1] === 'category' || parts[1] === 'tag') continue;
	if (parts[1] === '2018' || parts[1] === '2019' || parts[1] === '2022') continue;

	const html = readFileSync(htmlPath, 'utf8');

	if (!/function\s+(generator_|generateData)/.test(html)) continue;

	const archivePath = parts.slice(0, 2).join('/');
	const slug = pathToSlug(archivePath);
	const title = extractTitle(html);
	const { category, subcategory } = detectCategory(archivePath);

	try {
		const variants = extractVariants(html);

		if (variants.length === 0) {
			console.warn(`⚠  No variants extracted: ${archivePath}`);
			errorCount++;
			continue;
		}

		const hasVariantSelect = html.includes('generateData') && html.includes('<select');

		let valid = true;
		for (const variant of variants) {
			const errors = validateVariant(variant);
			if (errors.length > 0) {
				console.warn(`⚠  Validation errors in ${archivePath} (${variant.label}):`);
				for (const err of errors.slice(0, 3)) console.warn(`   ${err}`);
				if (errors.length > 3) console.warn(`   ... and ${errors.length - 3} more`);
				valid = false;
			}
		}

		const generator = {
			id: slug,
			title,
			category,
			subcategory,
			variants,
			hasVariantSelect
		};

		const outPath = join(OUTPUT_DIR, `${slug}.json`);
		writeFileSync(outPath, JSON.stringify(generator, null, 2));

		manifest.push({ id: slug, title, category, subcategory, hasVariantSelect });
		successCount++;
		console.log(`✓  ${slug} (${variants.length} variant${variants.length > 1 ? 's' : ''})${valid ? '' : ' ⚠'}`);
	} catch (err) {
		console.error(`✗  ${archivePath}: ${err.message}`);
		errorCount++;
	}
}

manifest.sort((a, b) => {
	if (a.category !== b.category) return a.category.localeCompare(b.category);
	if (a.subcategory !== b.subcategory) return a.subcategory.localeCompare(b.subcategory);
	return a.title.localeCompare(b.title);
});

writeFileSync(INDEX_PATH, JSON.stringify(manifest, null, 2));

console.log(`\nDone: ${successCount} generators extracted, ${errorCount} errors.`);
console.log(`Manifest written to ${INDEX_PATH}`);
