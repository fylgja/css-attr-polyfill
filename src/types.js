/**
 * Type validation and rendering for CSS attr() v2 substitution values.
 *
 * A scanned attribute value only earns a generated rule if it actually parses as the
 * declared type. Native attr() falls back to its fallback argument otherwise, so emitting
 * a rule for an unparseable value would diverge from browser behaviour.
 */

import valueParser from "postcss-value-parser";

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const INTEGER = /^[+-]?\d+$/;
const IDENT = /^-{0,2}(?:[A-Za-z_]|[^\x00-\x7F])(?:[\w-]|[^\x00-\x7F])*$/;
const HEX = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const COLOR_FN =
	/^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;

const CSS_WIDE_KEYWORDS = new Set([
	"initial",
	"inherit",
	"unset",
	"revert",
	"revert-layer",
	"default",
]);

/** Every named colour in CSS Color Level 4, plus the two keywords. */
const NAMED_COLORS = new Set([
	"aliceblue",
	"antiquewhite",
	"aqua",
	"aquamarine",
	"azure",
	"beige",
	"bisque",
	"black",
	"blanchedalmond",
	"blue",
	"blueviolet",
	"brown",
	"burlywood",
	"cadetblue",
	"chartreuse",
	"chocolate",
	"coral",
	"cornflowerblue",
	"cornsilk",
	"crimson",
	"cyan",
	"darkblue",
	"darkcyan",
	"darkgoldenrod",
	"darkgray",
	"darkgreen",
	"darkgrey",
	"darkkhaki",
	"darkmagenta",
	"darkolivegreen",
	"darkorange",
	"darkorchid",
	"darkred",
	"darksalmon",
	"darkseagreen",
	"darkslateblue",
	"darkslategray",
	"darkslategrey",
	"darkturquoise",
	"darkviolet",
	"deeppink",
	"deepskyblue",
	"dimgray",
	"dimgrey",
	"dodgerblue",
	"firebrick",
	"floralwhite",
	"forestgreen",
	"fuchsia",
	"gainsboro",
	"ghostwhite",
	"gold",
	"goldenrod",
	"gray",
	"green",
	"greenyellow",
	"grey",
	"honeydew",
	"hotpink",
	"indianred",
	"indigo",
	"ivory",
	"khaki",
	"lavender",
	"lavenderblush",
	"lawngreen",
	"lemonchiffon",
	"lightblue",
	"lightcoral",
	"lightcyan",
	"lightgoldenrodyellow",
	"lightgray",
	"lightgreen",
	"lightgrey",
	"lightpink",
	"lightsalmon",
	"lightseagreen",
	"lightskyblue",
	"lightslategray",
	"lightslategrey",
	"lightsteelblue",
	"lightyellow",
	"lime",
	"limegreen",
	"linen",
	"magenta",
	"maroon",
	"mediumaquamarine",
	"mediumblue",
	"mediumorchid",
	"mediumpurple",
	"mediumseagreen",
	"mediumslateblue",
	"mediumspringgreen",
	"mediumturquoise",
	"mediumvioletred",
	"midnightblue",
	"mintcream",
	"mistyrose",
	"moccasin",
	"navajowhite",
	"navy",
	"oldlace",
	"olive",
	"olivedrab",
	"orange",
	"orangered",
	"orchid",
	"palegoldenrod",
	"palegreen",
	"paleturquoise",
	"palevioletred",
	"papayawhip",
	"peachpuff",
	"peru",
	"pink",
	"plum",
	"powderblue",
	"purple",
	"rebeccapurple",
	"red",
	"rosybrown",
	"royalblue",
	"saddlebrown",
	"salmon",
	"sandybrown",
	"seagreen",
	"seashell",
	"sienna",
	"silver",
	"skyblue",
	"slateblue",
	"slategray",
	"slategrey",
	"snow",
	"springgreen",
	"steelblue",
	"tan",
	"teal",
	"thistle",
	"tomato",
	"turquoise",
	"violet",
	"wheat",
	"white",
	"whitesmoke",
	"yellow",
	"yellowgreen",
	"transparent",
	"currentcolor",
]);

const UNITS = {
	length: new Set([
		"px",
		"em",
		"rem",
		"ex",
		"ch",
		"rex",
		"rch",
		"cap",
		"rcap",
		"ic",
		"ric",
		"lh",
		"rlh",
		"vw",
		"vh",
		"vi",
		"vb",
		"vmin",
		"vmax",
		"svw",
		"svh",
		"svi",
		"svb",
		"svmin",
		"svmax",
		"lvw",
		"lvh",
		"lvi",
		"lvb",
		"lvmin",
		"lvmax",
		"dvw",
		"dvh",
		"dvi",
		"dvb",
		"dvmin",
		"dvmax",
		"cqw",
		"cqh",
		"cqi",
		"cqb",
		"cqmin",
		"cqmax",
		"cm",
		"mm",
		"q",
		"in",
		"pt",
		"pc",
	]),
	angle: new Set(["deg", "grad", "rad", "turn"]),
	time: new Set(["s", "ms"]),
	resolution: new Set(["dpi", "dpcm", "dppx", "x"]),
	frequency: new Set(["hz", "khz"]),
	flex: new Set(["fr"]),
};

/** Every unit accepted by the `<attr-unit>` form, e.g. `attr(data-w px)`. */
const ALL_UNITS = new Set([
	"%",
	...Object.values(UNITS).flatMap((set) => [...set]),
]);

/**
 * Split a dimension into its numeric part and its lowercased unit.
 *
 * @param {string} value
 * @returns {{ number: string, unit: string } | null}
 */
function splitDimension(value) {
	const match =
		/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-Z%]+)$/.exec(value);
	return match ? { number: match[1], unit: match[2].toLowerCase() } : null;
}

/**
 * @param {string} value
 * @param {string} kind key of UNITS
 * @returns {boolean}
 */
function isDimension(value, kind) {
	const parts = splitDimension(value);
	if (parts) return UNITS[kind].has(parts.unit);
	// A unitless zero is a valid <length>, but not a valid <angle>, <time> or <frequency>.
	return kind === "length" && NUMBER.test(value) && Number(value) === 0;
}

/**
 * @param {string} value
 * @returns {boolean}
 */
function isPercentage(value) {
	const parts = splitDimension(value);
	return parts ? parts.unit === "%" : false;
}

/**
 * @param {string} value
 * @returns {boolean}
 */
function isColor(value) {
	const lower = value.toLowerCase();
	return HEX.test(value) || NAMED_COLORS.has(lower) || COLOR_FN.test(value);
}

/**
 * @param {string} value
 * @returns {boolean}
 */
function isCustomIdent(value) {
	return IDENT.test(value) && !CSS_WIDE_KEYWORDS.has(value.toLowerCase());
}

const MATH_FN = new Set([
	"calc",
	"min",
	"max",
	"clamp",
	"round",
	"mod",
	"rem",
	"abs",
	"sign",
	"sin",
	"cos",
	"tan",
	"asin",
	"acos",
	"atan",
	"atan2",
	"pow",
	"sqrt",
	"hypot",
	"log",
	"exp",
]);

/** Functions whose contents cannot be checked before the browser resolves them. */
const OPAQUE_FN = new Set(["var", "env", "attr"]);

/**
 * Whether a value is a single math function whose dimensions fit the allowed units.
 *
 * The resolved type is only checked loosely: every dimension inside must use one of the
 * allowed units, and plain numbers are always fine since they scale the rest.
 * Anything inside var(), env() or attr() is left for the browser to resolve.
 *
 * @param {string} value
 * @param {Set<string>} units lowercased units the declared type accepts, `%` included
 * @returns {boolean}
 */
function isMath(value, units) {
	if (!value.endsWith(")")) return false;

	const { nodes } = valueParser(value);
	const [root] = nodes;
	if (nodes.length !== 1 || root.type !== "function") return false;
	if (!MATH_FN.has(root.value.toLowerCase())) return false;

	let valid = true;
	valueParser.walk(root.nodes, (node) => {
		if (!valid) return false;
		if (node.type === "function") {
			const name = node.value.toLowerCase();
			if (OPAQUE_FN.has(name)) return false;
			// An unnamed function is a plain parenthesised group, as in calc((1px + 2px) * 2).
			if (name && !MATH_FN.has(name)) valid = false;
			return undefined;
		}
		if (node.type !== "word") return undefined;
		const parts = splitDimension(node.value);
		if (parts && !units.has(parts.unit)) valid = false;
		return undefined;
	});
	return valid;
}

const NO_UNITS = new Set();
const PERCENT = new Set(["%"]);
const LENGTH_PERCENT = new Set([...UNITS.length, "%"]);

/**
 * Accept a literal matched by `check`, or a math function using only `units`.
 *
 * @param {(value: string) => boolean} check
 * @param {Set<string>} units
 * @returns {(value: string) => boolean}
 */
const orMath = (check, units) => (v) => check(v) || isMath(v, units);

/** Predicates for each `type(<syntax>)` this package understands. */
const SYNTAX = {
	"<number>": orMath((v) => NUMBER.test(v), NO_UNITS),
	"<integer>": orMath((v) => INTEGER.test(v), NO_UNITS),
	"<length>": orMath((v) => isDimension(v, "length"), UNITS.length),
	"<angle>": orMath((v) => isDimension(v, "angle"), UNITS.angle),
	"<time>": orMath((v) => isDimension(v, "time"), UNITS.time),
	"<resolution>": orMath((v) => isDimension(v, "resolution"), UNITS.resolution),
	"<frequency>": orMath((v) => isDimension(v, "frequency"), UNITS.frequency),
	"<flex>": (v) => isDimension(v, "flex"),
	"<percentage>": orMath(isPercentage, PERCENT),
	"<length-percentage>": orMath(
		(v) => isDimension(v, "length") || isPercentage(v),
		LENGTH_PERCENT,
	),
	"<color>": isColor,
	"<custom-ident>": isCustomIdent,
	"<string>": () => true,
	"<url>": (v) => v.length > 0,
};

/**
 * Escape a value for use inside a double-quoted CSS string.
 *
 * @param {string} value
 * @returns {string}
 */
export function quoteString(value) {
	return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Bases whose values may contain separators of their own, so they cannot be split. */
const UNSPLITTABLE = new Set(["<string>", "<url>"]);

/**
 * @typedef {object} SyntaxComponent
 * @property {string} base a `<type>` name, or a bare keyword
 * @property {"" | "+" | "#"} multiplier `+` for a space list, `#` for a comma list
 * @property {(value: string) => boolean} check validates a single item
 */

/**
 * Parse one `|` separated component: a known `<type>` or a keyword, plus a multiplier.
 *
 * @param {string} component
 * @returns {SyntaxComponent | null} null when unsupported
 */
function parseComponent(component) {
	const last = component.at(-1);
	const multiplier = last === "+" || last === "#" ? last : "";
	const base = multiplier ? component.slice(0, -1) : component;

	if (Object.hasOwn(SYNTAX, base)) {
		if (multiplier && UNSPLITTABLE.has(base)) return null;
		return { base, multiplier, check: SYNTAX[base] };
	}

	// Keywords match exactly, the same way @property syntax treats them.
	if (isCustomIdent(base)) return { base, multiplier, check: (v) => v === base };
	return null;
}

/**
 * Split a `type()` syntax into its `|` separated components.
 *
 * @param {string} syntax
 * @returns {SyntaxComponent[] | null} null when any component is unsupported
 */
function parseSyntax(syntax) {
	const components = syntax.split("|").map((part) => parseComponent(part.trim()));
	return components.every(Boolean) ? components : null;
}

/**
 * Split a value on a separator, ignoring separators nested in functions or quotes.
 *
 * @param {string} value
 * @param {"+" | "#"} multiplier `+` splits on whitespace, `#` on commas
 * @returns {string[]} trimmed items, empty ones included so the caller can reject them
 */
function splitTopLevel(value, multiplier) {
	const items = [];
	let depth = 0;
	let quote = "";
	let current = "";

	for (const char of value) {
		if (quote) {
			if (char === quote) quote = "";
		} else if (char === '"' || char === "'") {
			quote = char;
		} else if (char === "(") {
			depth++;
		} else if (char === ")") {
			depth--;
		} else if (depth === 0) {
			const separates = multiplier === "#" ? char === "," : /\s/.test(char);
			if (separates) {
				if (multiplier === "#" || current) items.push(current.trim());
				current = "";
				continue;
			}
		}
		current += char;
	}

	if (multiplier === "#" || current) items.push(current.trim());
	return items;
}

/**
 * Whether a `type()` syntax string is supported, including multipliers and `|` unions.
 *
 * @param {string} syntax
 * @returns {boolean}
 */
export function isKnownSyntax(syntax) {
	return parseSyntax(syntax) !== null;
}

/**
 * Whether an identifier is usable as an `<attr-unit>`.
 *
 * @param {string} unit
 * @returns {boolean}
 */
export function isAttrUnit(unit) {
	return ALL_UNITS.has(unit.toLowerCase());
}

/**
 * Render a value against a single syntax component.
 *
 * @param {string} value raw attribute value
 * @param {string} trimmed the same value without surrounding whitespace
 * @param {SyntaxComponent} component
 * @returns {string | null}
 */
function renderComponent(value, trimmed, { base, multiplier, check }) {
	if (multiplier) {
		const items = splitTopLevel(trimmed, multiplier);
		if (!items.length || !items.every((item) => item && check(item))) return null;
		return items.join(multiplier === "#" ? ", " : " ");
	}

	if (!check(trimmed)) return null;
	if (base === "<string>") return quoteString(value);
	if (base === "<url>") return `url(${quoteString(value)})`;
	return trimmed;
}

/**
 * Render an attribute value as the CSS token sequence attr() would substitute.
 *
 * @param {string} value raw attribute value from markup or a safelist
 * @param {import("./parse-attr.js").AttrType} type
 * @returns {string | null} substitution text, or null when the value is invalid for the type
 */
export function renderValue(value, type) {
	const trimmed = value.trim();

	switch (type.kind) {
		case "string":
		case "raw-string":
			return quoteString(value);

		case "unit": {
			if (!NUMBER.test(trimmed)) return null;
			return `${trimmed}${type.unit}`;
		}

		case "syntax": {
			const components = parseSyntax(type.syntax);
			if (!components) return null;
			// Like native attr(), the first component the value parses as wins.
			for (const component of components) {
				const rendered = renderComponent(value, trimmed, component);
				if (rendered !== null) return rendered;
			}
			return null;
		}

		default:
			return null;
	}
}
