// T-03: lint gate for CI. jsx-a11y recommended rules are errors in src; any rule set to "warn"
// below is a known backlog item for T-12 (UI/UX baseline), not a pass.
// Warn-only (T-12 backlog): jsx-a11y/no-autofocus (src/extra.jsx search input), no-unused-vars.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default [
  {ignores:['dist/**','node_modules/**','tools/**','coverage/**','.usam-ops/**']},
  {
    files:['src/**/*.{js,jsx}'],
    languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:{...globals.browser},parserOptions:{ecmaFeatures:{jsx:true}}},
    plugins:{react,'jsx-a11y':jsxA11y},
    settings:{react:{version:'18.3'}},
    rules:{
      ...jsxA11y.flatConfigs.recommended.rules,
      // role="ADMIN" is a prop on the StaffConsole component, not an ARIA role on a DOM element.
      'jsx-a11y/aria-role':['error',{ignoreNonDOM:true}],
      'jsx-a11y/no-autofocus':'warn',
      'react/jsx-uses-vars':'error',
      'react/jsx-uses-react':'error'
    }
  },
  {
    files:['server/**/*.mjs','scripts/**/*.mjs','tests/**/*.mjs','*.js','*.mjs'],
    languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:{...globals.node,...globals.browser}},
    rules:{
      ...js.configs.recommended.rules,
      // Empty catch blocks are used on purpose (best-effort cleanup, optional probes).
      'no-empty':['error',{allowEmptyCatch:true}],
      'no-unused-vars':'warn'
    }
  }
];
