const config = {
  extends: ["stylelint-config-standard"],
  overrides: [
    {
      // 从 r2 静态原型原样搬来的样式（文件名前缀即原加载顺序）。保留颜色等项目规则；
      // 关掉排版类与「选择器顺序」类规则——按它们改写会改变层叠顺序，破坏与原型的像素一致。
      files: ["src/styles/**/*.css"],
      rules: {
        "declaration-block-single-line-max-declarations": null,
        "no-descending-specificity": null,
        "no-duplicate-selectors": null,
        "comment-empty-line-before": null,
        "at-rule-empty-line-before": null,
        "rule-empty-line-before": null,
        "declaration-empty-line-before": null,
        "keyframes-name-pattern": null,
        "selector-class-pattern": null,
        "selector-id-pattern": null,
        "custom-property-pattern": null,
        "property-no-vendor-prefix": null,
        "selector-attribute-quotes": null,
      },
    },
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
