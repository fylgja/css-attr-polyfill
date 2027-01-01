import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	isAttrUnit,
	isKnownSyntax,
	quoteString,
	renderValue,
} from "../src/types.js";

const syntax = (s) => ({ kind: "syntax", syntax: s });

describe("renderValue", () => {
	it("accepts values that parse as the declared type", () => {
		assert.equal(renderValue("2", syntax("<number>")), "2");
		assert.equal(renderValue("0.5", syntax("<number>")), "0.5");
		assert.equal(renderValue("-3e2", syntax("<number>")), "-3e2");
		assert.equal(renderValue("10px", syntax("<length>")), "10px");
		assert.equal(renderValue("50%", syntax("<percentage>")), "50%");
		assert.equal(renderValue("90deg", syntax("<angle>")), "90deg");
		assert.equal(renderValue("--tip", syntax("<custom-ident>")), "--tip");
		assert.equal(renderValue("#fff", syntax("<color>")), "#fff");
		assert.equal(
			renderValue("oklch(50% 0 0)", syntax("<color>")),
			"oklch(50% 0 0)",
		);
	});

	it("accepts every CSS named colour, not a hand-picked subset", () => {
		for (const name of [
			"rebeccapurple",
			"cornflowerblue",
			"lightgoldenrodyellow",
			"peru",
		]) {
			assert.equal(renderValue(name, syntax("<color>")), name);
		}
	});

	it("rejects values that do not, so attr()'s own fallback applies instead", () => {
		assert.equal(renderValue("abc", syntax("<number>")), null);
		assert.equal(renderValue("2", syntax("<length>")), null);
		assert.equal(renderValue("10", syntax("<percentage>")), null);
		assert.equal(renderValue("notacolour", syntax("<color>")), null);
	});

	it("treats a unitless zero as a length but not as an angle or time", () => {
		assert.equal(renderValue("0", syntax("<length>")), "0");
		assert.equal(renderValue("0", syntax("<angle>")), null);
		assert.equal(renderValue("0", syntax("<time>")), null);
	});

	it("rejects CSS-wide keywords as custom idents", () => {
		for (const keyword of [
			"initial",
			"inherit",
			"unset",
			"revert",
			"REVERT-LAYER",
		]) {
			assert.equal(
				renderValue(keyword, syntax("<custom-ident>")),
				null,
				keyword,
			);
		}
	});

	it("rejects idents that cannot start an identifier", () => {
		assert.equal(renderValue("1foo", syntax("<custom-ident>")), null);
		assert.equal(renderValue("-2foo", syntax("<custom-ident>")), null);
	});

	it("quotes string types and wraps urls", () => {
		assert.equal(renderValue("hi", { kind: "string" }), '"hi"');
		assert.equal(renderValue("hi", { kind: "raw-string" }), '"hi"');
		assert.equal(renderValue("a/b.png", syntax("<url>")), 'url("a/b.png")');
	});

	it("appends the declared attr-unit to a bare number", () => {
		assert.equal(renderValue("3", { kind: "unit", unit: "px" }), "3px");
		assert.equal(renderValue("3", { kind: "unit", unit: "%" }), "3%");
		assert.equal(renderValue("3px", { kind: "unit", unit: "px" }), null);
	});
});

describe("quoteString", () => {
	it("escapes backslashes and double quotes", () => {
		assert.equal(quoteString('he said "hi"'), '"he said \\"hi\\""');
		assert.equal(quoteString("a\\b"), '"a\\\\b"');
	});
});

describe("syntax and unit lookups", () => {
	it("recognises supported syntaxes and units", () => {
		assert.ok(isKnownSyntax("<number>"));
		assert.ok(!isKnownSyntax("<weird>"));
		assert.ok(isAttrUnit("px"));
		assert.ok(isAttrUnit("%"));
		assert.ok(!isAttrUnit("bananas"));
	});

	it("recognises + and # multipliers on splittable syntaxes", () => {
		assert.ok(isKnownSyntax("<custom-ident>+"));
		assert.ok(isKnownSyntax("<length>#"));
		assert.ok(!isKnownSyntax("<weird>+"));
		assert.ok(!isKnownSyntax("<string>+"));
		assert.ok(!isKnownSyntax("<url>#"));
	});
});

describe("renderValue with multipliers", () => {
	it("joins space separated items for +", () => {
		assert.equal(
			renderValue("center  space-between", syntax("<custom-ident>+")),
			"center space-between",
		);
		assert.equal(renderValue("end", syntax("<custom-ident>+")), "end");
	});

	it("joins comma separated items for #", () => {
		assert.equal(
			renderValue("1px,2px , 3px", syntax("<length>#")),
			"1px, 2px, 3px",
		);
	});

	it("keeps functions intact while splitting", () => {
		assert.equal(
			renderValue("rgb(0 0 0) red", syntax("<color>+")),
			"rgb(0 0 0) red",
		);
	});

	it("rejects lists with an invalid or empty item", () => {
		assert.equal(renderValue("center 2px", syntax("<custom-ident>+")), null);
		assert.equal(renderValue("1px,,2px", syntax("<length>#")), null);
		assert.equal(renderValue("", syntax("<custom-ident>+")), null);
	});
});

describe("renderValue with math functions", () => {
	it("accepts math functions for numeric types", () => {
		assert.equal(
			renderValue("calc(100% - 2rem)", syntax("<length-percentage>")),
			"calc(100% - 2rem)",
		);
		assert.equal(
			renderValue("min(100%, 40rem)", syntax("<length-percentage>")),
			"min(100%, 40rem)",
		);
		assert.equal(
			renderValue("clamp(1rem, 5vw, 3rem)", syntax("<length>")),
			"clamp(1rem, 5vw, 3rem)",
		);
		assert.equal(renderValue("calc(2 * 3)", syntax("<integer>")), "calc(2 * 3)");
		assert.equal(renderValue("calc(45deg * 2)", syntax("<angle>")), "calc(45deg * 2)");
	});

	it("accepts nested groups and leaves var() to the browser", () => {
		assert.equal(
			renderValue("calc((1px + 2px) * 2)", syntax("<length>")),
			"calc((1px + 2px) * 2)",
		);
		assert.equal(
			renderValue("calc(var(--gap, 1deg) * 2)", syntax("<length>")),
			"calc(var(--gap, 1deg) * 2)",
		);
	});

	it("rejects units the type does not accept", () => {
		assert.equal(renderValue("calc(1rem * 2)", syntax("<number>")), null);
		assert.equal(renderValue("calc(10deg)", syntax("<length>")), null);
		assert.equal(renderValue("min(50%, 1px)", syntax("<percentage>")), null);
	});

	it("rejects other functions and trailing tokens", () => {
		assert.equal(renderValue("foo(1px)", syntax("<length>")), null);
		assert.equal(renderValue("calc(1px) 2px", syntax("<length>")), null);
		assert.equal(renderValue("calc(1fr)", syntax("<flex>")), null);
	});

	it("keeps math functions intact in lists", () => {
		assert.equal(
			renderValue("calc(1px + 2px) 3px", syntax("<length>+")),
			"calc(1px + 2px) 3px",
		);
	});
});

describe("union syntax", () => {
	it("recognises | between types and keywords", () => {
		assert.ok(isKnownSyntax("<length> | auto"));
		assert.ok(isKnownSyntax("<length-percentage> | auto | fit-content"));
		assert.ok(isKnownSyntax("<number> | <length>+"));
		assert.ok(!isKnownSyntax("<length> | <weird>"));
		assert.ok(!isKnownSyntax("<length> | inherit"));
	});

	it("renders the first component the value parses as", () => {
		const type = syntax("<length-percentage> | auto | fit-content");
		assert.equal(renderValue("20rem", type), "20rem");
		assert.equal(renderValue("min(100%, 40rem)", type), "min(100%, 40rem)");
		assert.equal(renderValue("fit-content", type), "fit-content");
		assert.equal(renderValue("auto", type), "auto");
	});

	it("matches keywords exactly", () => {
		const type = syntax("<length> | auto");
		assert.equal(renderValue("AUTO", type), null);
		assert.equal(renderValue("none", type), null);
	});

	it("renders strings quoted when that component matches", () => {
		assert.equal(renderValue("hi", syntax("<number> | <string>")), '"hi"');
		assert.equal(renderValue("2", syntax("<number> | <string>")), "2");
	});
});
