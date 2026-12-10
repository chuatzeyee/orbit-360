# engine

The rules of the product as pure functions: questionnaire and report template
definitions, assignment and cycle rules, answer rules, results under the
anonymity thresholds, report scoring and layout, and the words and figures of
an export. No framework, no database, no platform module: it may import
`@orbit360/contract` and `zod`, and nothing else (the lint rule holds it to
that). It runs the same in a browser and under the test runner.

Import it as `@orbit360/engine`.

## Running unit tests

Run `nx test engine`. The specs run under Jest, as the contract's do.
