// @ts-check

import { ESLint } from 'eslint';
import { createLintUtils } from '../helpers/lint-utils.js';

describe('javascript config', () => {
  const { setup, teardown, loadConfig, loadRules, lint, requiresTypeChecking } =
    createLintUtils('javascript', '*.js');

  beforeAll(setup);

  afterAll(teardown);

  it('should load config for JavaScript file', async () => {
    await expect(loadConfig('index.js')).resolves.not.toThrow();
  });

  it('should load config for TypeScript file', async () => {
    await expect(loadConfig('src/utils.ts')).resolves.not.toThrow();
  });

  it('should have explicitly added rule', async () => {
    const config = await loadConfig();
    expect(config.rules).toHaveProperty('eqeqeq', [
      2,
      'always',
      { null: 'never' },
    ]);
  });

  it('should have implicitly extended rule', async () => {
    const config = await loadConfig();
    expect(config.rules).toHaveProperty('no-const-assign', [2]);
  });

  it('should not include any rule which requires type checking', async () => {
    const rules = await loadRules();
    const rulesWithTypes = Object.entries(rules)
      .filter(([, meta]) => requiresTypeChecking(meta))
      .map(([ruleId]) => ruleId);
    expect(rulesWithTypes).toHaveLength(0);
  });

  it('should have rule disabled if test file pattern matches', async () => {
    const config = await loadConfig('utils.spec.js');
    expect(config.rules).toHaveProperty(
      '@typescript-eslint/no-non-null-assertion',
      [0],
    );
  });

  it('should have rule disabled if known config file pattern matches', async () => {
    const config = await loadConfig('jest.config.ts');
    expect(config.rules).toHaveProperty(
      'import-x/no-anonymous-default-export',
      [0],
    );
  });

  it('should have rule disabled if generated file pattern matches', async () => {
    const config = await loadConfig(
      'src/graphql/generated/introspection-result.ts',
    );
    expect(config.rules).toHaveProperty('unicorn/no-abusive-eslint-disable', [
      0,
    ]);
  });

  it('should not throw when linting project without tsconfig', async () => {
    await expect(lint(['*.js'])).resolves.not.toThrow();
  });

  it('should only warn for all unicorn plugin rules', async () => {
    const config = await loadConfig();
    const unicornErrorRules = Object.entries(config.rules ?? {})
      .filter(([ruleId]) => ruleId.startsWith('unicorn/'))
      .filter(([, entry]) => {
        const severity = Array.isArray(entry) ? entry[0] : entry;
        return severity === 'error' || severity === 2;
      });
    expect(unicornErrorRules).toHaveLength(0);
  });

  it.each([
    'unicorn/prevent-abbreviations',
    'unicorn/name-replacements', // renamed from prevent-abbreviations
    'unicorn/no-array-for-each',
    'unicorn/no-for-each', // renamed from no-array-for-each
  ])('should disable %s', async ruleId => {
    const config = await loadConfig();
    expect(config.rules?.[ruleId]).toHaveProperty('0', 0);
  });
});

describe('javascript config with newer eslint-plugin-unicorn', () => {
  beforeEach(() => {
    vi.resetModules();
    // simulates breaking changes from v65 (better-regex has no options) and v77 (no flat/recommended)
    vi.doMock('eslint-plugin-unicorn', async importOriginal => {
      /** @type {{ default: import('eslint').ESLint.Plugin }} */
      const { default: plugin } = await importOriginal();
      return {
        default: {
          ...plugin,
          configs: { recommended: plugin.configs?.['recommended'] },
          rules: {
            ...plugin.rules,
            'better-regex': { meta: { deprecated: true }, create: () => ({}) },
          },
        },
      };
    });
  });

  afterEach(() => {
    vi.doUnmock('eslint-plugin-unicorn');
    vi.resetModules();
  });

  it('should load valid config with recommended rules', async () => {
    const { default: javascript } = await import(
      '../../src/configs/javascript.js'
    );
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: javascript,
    });
    /** @type {import('eslint').Linter.Config} */
    const config = await eslint.calculateConfigForFile('index.js');
    expect(config.rules).toHaveProperty(['unicorn/catch-error-name', 0], 1);
  });
});
