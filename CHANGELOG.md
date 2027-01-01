# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
[unreleased]: https://github.com/fylgja/css-attr-polyfill/compare/1.0.4...HEAD

## 1.0.4 - 2027-01-02

### Fixed

- Split mode no longer overrides exact attribute rules such as `[data-mx="auto"]`. The fallback loads after the source, so its bare `[data-mx]` rule won. Those rules are now repeated in the fallback, after the generated ones.

## 1.0.3 - 2027-01-01

### Added

- Math functions such as `calc()`, `min()` and `clamp()` are valid values for numeric types, so `data-w="min(100%, 40rem)"` works against `type(<length-percentage>)`.
- Union syntax in `type()`, such as `type(<length-percentage> | auto)`, mixing types and keywords.
- Safelist lists can mix single values and ranges, such as `"0.5, 1..12, 16"`.

### Fixed

- Safelist values with a comma inside a function, such as `min(100%, 10rem)`, are no longer split in two.

## 1.0.2 - 2026-12-29

### Added

- Support for the `+` and `#` multipliers in `type()`, such as `type(<custom-ident>+)`, so an attribute can hold a space or comma separated list.

## 1.0.1 - 2026-12-29

### Changed

- Values that are invalid for the `attr()` type no longer produce a warning when the stylesheet already has an exact attribute rule for them, such as `[data-mx="auto"]`.

## 1.0.0 - 2026-09-07

Initial Release 🎉
