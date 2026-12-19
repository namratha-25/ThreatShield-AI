// Fails when a screen contains English text that is not in src/i18n/*.json.  Run: npm run check:i18n
import { readFileSync } from 'node:fs';

import i18next from 'eslint-plugin-i18next';
import tseslint from 'typescript-eslint';

// Names and technical terms that are the same in every language. Keep this list short.
const TERMS = [
  'SHA-?(1|256|512)', 'MD5', 'UPI', 'OTP', 'PDF', 'URL', 'IP', 'AI', 'ID', 'APK', 'LSB', 'MSB', 'DCT', 'PSNR', 'MSE', 'SSIM', 'EXIF',
  'XOR', 'AES(-256)?(-GCM)?', 'ASCII', 'UTF-8', 'Hex', 'Base64', 'PNG', 'JPE?G', 'BMP', 'WAV', 'JSON', 'CSV', 'MITRE', 'CVE', 'CVSS', 'SOC',
  'R', 'G', 'B', 'RGB', 'A', 'KB', 'MB', 'GB', 'Hz', 'KHz', 'dB', 'ms', 'px', 'bits?', 'bpp', 'ThreatShield(-AI)?', 'N/A', 'H', 'REP-STEG', 'm', 's', 'v', 'CMP', 'CAS', 'cybercrime\\.gov\\.in',
];
// Digits and punctuation only, terms with digits and punctuation between them, and HTML entities.
const NOT_TEXT = String.raw`(?:[^\p{L}]|&\w+;)*`;
const SAME_EVERYWHERE = new RegExp(`^${NOT_TEXT}(?:(?:${TERMS.join('|')})(?![\\p{L}])${NOT_TEXT})*$`, 'u');

// In code outside JSX a string can be a class name or an API value, so only text that reads like English counts:
// a capitalised word followed by another word, or several words that end like a sentence.
const NOT_A_SENTENCE = /^(?!.*(?<![\w-])[A-Z][\w'’-]*[,:]? +[A-Za-z(&])(?!.*[a-z]{2,} [a-z]{2,}.*[.!?…]$)/su;

// A fixed API value with a translation in the "values" section: useLabel() translates it where it is shown
const VALUES = Object.keys(JSON.parse(readFileSync(new URL('./src/i18n/en.json', import.meta.url), 'utf8')).values)
  .map(key => new RegExp(`^[^a-z0-9]*${key.replace(/_/g, '[^a-z0-9]+')}[^a-z0-9]*$`, 'i'));

const message = 'English text outside src/i18n. Use t() or useLabel()';
const CODE_ATTRIBUTES = [
  'className', 'style', 'type', 'key', 'id', 'variant', 'size', 'icon', 'to', 'name', 'role', 'htmlFor', 'href', 'target', 'rel', 'accept',
  'lang', 'value', 'tone', 'maxWidth', 'autoComplete', 'inputMode', 'data-.*', 'aria-(live|current|haspopup|controls|labelledby|describedby)',
];

export default [
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/i18n/**', 'src/types/**'],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    linterOptions: { reportUnusedDisableDirectives: false },
    // The same rule twice with different options, which needs two names
    plugins: { screen: i18next, code: i18next },
    rules: {
      'screen/no-literal-string': ['error', {
        mode: 'jsx-text-only', message, 'should-validate-template': true, words: { exclude: [SAME_EVERYWHERE] },
      }],
      'code/no-literal-string': ['error', {
        mode: 'all', message, 'should-validate-template': true, words: { exclude: [SAME_EVERYWHERE, NOT_A_SENTENCE, ...VALUES] },
        'jsx-attributes': { exclude: CODE_ATTRIBUTES },
        'object-properties': { exclude: ['className'] },
        callees: { exclude: ['t', 'label', 'console\\..*', 'require', 'includes', 'startsWith', 'endsWith', 'indexOf', 'addEventListener'] },
      }],
    },
  },
  {
    // Sample data of the simulators, demo-fill values and values sent to the API. Not screen text: the titles, tabs, buttons
    // and JSX text of these files stay under the rule above. English letter template of the citizen scam room: see translations/REVIEW.md.
    files: [
      'src/components/defense/InvestigationProcess.tsx', 'src/components/defense/SOCAnalystWorkspace.tsx',
      'src/components/safety/scamRoom.ts', 'src/components/layout/PersonnelProfileCard.tsx', 'src/pages/SteganographyStudioPage.tsx',
      'src/pages/PublicSafetyPortal.tsx', 'src/pages/DefensePortal.tsx', 'src/pages/ForensicsPortal.tsx', 'src/pages/LoginPage.tsx',
      'src/components/cases/EvidenceCorrelationWorkspace.tsx', 'src/components/cases/InvestigationCaseOverview.tsx',
      'src/components/cases/ReconnaissanceConsole.tsx', 'src/components/defense/CaseFilesVault.tsx', 'src/components/defense/SupervisorWorkspace.tsx',
    ],
    rules: { 'code/no-literal-string': 'off' },
  },
];
