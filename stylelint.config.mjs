const config = {
  extends: ["stylelint-config-standard"],
  overrides: [
    {
      files: ["**/*.module.css"],
      rules: {
        "selector-pseudo-class-no-unknown": [
          true,
          { ignorePseudoClasses: ["global"] },
        ],
      },
    },
  ],
  rules: {
    "color-no-hex": true,
    "import-notation": "string",
    "at-rule-no-unknown": [
      true,
      { ignoreAtRules: ["theme", "source", "custom-variant"] },
    ],
    "at-rule-empty-line-before": [
      "always",
      { ignoreAtRules: ["source", "custom-variant"] },
    ],
  },
};

export default config;
