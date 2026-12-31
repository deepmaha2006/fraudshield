// ESLint flat config: correctness + Node/browser security rules.
const js = require('@eslint/js');
const security = require('eslint-plugin-security');
const globals = require('globals');

const hardening = {
    'no-eval': 'error',
    'no-implied-eval': 'error',
    'no-new-func': 'error',
    'no-script-url': 'error',
    'no-proto': 'error',
    'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
};

module.exports = [
    { ignores: ['node_modules/**', 'data/**', 'backups/**', 'coverage/**', 'public/js/vendor/**', 'rust/**', 'rust-engine/**'] },
    js.configs.recommended,
    security.configs.recommended,
    {
        files: ['**/*.js'],
        languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: { ...globals.node } },
        rules: {
            ...hardening,
            // Dynamic property access on internal lookup tables is pervasive and safe here;
            // user-controlled keys are validated before use.
            'security/detect-object-injection': 'off',
        },
    },
    {
        // Classic scripts sharing a few page-level namespaces (FS, Report, Drawer) defined by core/report/drawer.js.
        files: ['public/js/**/*.js'],
        languageOptions: { sourceType: 'script', globals: { ...globals.browser, FS: 'readonly', Report: 'readonly', Drawer: 'readonly', Chart: 'readonly', THREE: 'readonly', FSWorld: 'readonly', FSGlobe: 'readonly', FSJourney: 'readonly', FSMotion: 'readonly', FSScenes: 'readonly', Lenis: 'readonly', gsap: 'readonly', ScrollTrigger: 'readonly', FTPref: 'readonly', FSRules: 'readonly', FTArt: 'readonly', FTStack: 'readonly', FTSorter: 'readonly', FTPage: 'readonly', FTShader: 'readonly', FTC: 'readonly', SmTurnstile: 'readonly', SmPictures: 'readonly', SmScene: 'readonly', SmAuth: 'readonly' } },
        rules: {
            'no-redeclare': ['error', { builtinGlobals: false }],
            'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^(FS|FTC|Report|Drawer)$' }],
        },
    },
    {
        files: ['public/sw.js'],
        languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
    },
    {
        // rust-anything enabled blocks assign native exports to existing function names.
        // This is intentional and correct; suppressing for the engine directory only.
        files: ['engine/**/*.js'],
        rules: { 'no-func-assign': 'off' },
    },
    {
        // Operator CLI scripts take paths from the operator by design.
        files: ['scripts/**/*.js'],
        rules: { 'security/detect-non-literal-fs-filename': 'off' },
    },
    {
        files: ['tests/**/*.js'],
        rules: { 'security/detect-non-literal-fs-filename': 'off', 'security/detect-child-process': 'off', 'no-script-url': 'off' },
    },
];
