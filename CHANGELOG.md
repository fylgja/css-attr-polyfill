# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]
[unreleased]: https://github.com/fylgja/css-attr-polyfill/compare/1.0.2...HEAD

## 1.0.2 - 2026-12-29

### Added

- Support for the `+` and `#` multipliers in `type()`, such as `type(<custom-ident>+)`, so an attribute can hold a space or comma separated list.

## 1.0.1 - 2026-12-29

### Changed

- Values that are invalid for the `attr()` type no longer produce a warning when the stylesheet already has an exact attribute rule for them, such as `[data-mx="auto"]`.

## 1.0.0 - 2026-09-07

Initial Release 🎉
