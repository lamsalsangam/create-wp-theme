#!/usr/bin/env node
/**
 * create-wp-theme — WordPress FSE Theme Scaffolding Generator
 *
 * Usage:
 *   bun run create-wp-theme.js
 */

import { mkdirSync, writeFileSync, existsSync } from "fs";
import { join, resolve } from "path";
import { execSync } from "child_process";
import { createInterface } from "readline";

// ─── ANSI helpers ────────────────────────────────────────────────────────────

const S_BAR = "\x1b[90m\u2502\x1b[0m";       // │
const S_CONNECT = "\x1b[90m\u2502\x1b[0m";   // │
const S_CORNER_TL = "\x1b[90m\u250C\x1b[0m";  // ┌
const S_CORNER_BL = "\x1b[90m\u2514\x1b[0m";  // └
const S_STEP = "\x1b[90m\u250A\x1b[0m";       // ┊
const S_RADIO_ON = "\x1b[36m\u25C6\x1b[0m";   // ◆
const S_RADIO_OFF = "\x1b[90m\u25C7\x1b[0m";  // ◇
const S_CHECK = "\x1b[32m\u2713\x1b[0m";      // ✓
const S_WARN = "\x1b[33m\u25B2\x1b[0m";       // ▲

const esc = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  italic: "\x1b[3m",
  underline: "\x1b[4m",
  // colors
  white: "\x1b[97m",
  gray: "\x1b[90m",
  red: "\x1b[91m",
  green: "\x1b[92m",
  yellow: "\x1b[93m",
  blue: "\x1b[94m",
  magenta: "\x1b[95m",
  cyan: "\x1b[96m",
  // bg
  bgRed: "\x1b[41m",
  // cursor
  up: "\x1b[A",
  clearLine: "\x1b[2K",
  toStart: "\r",
};

const log = (msg = "") => console.log(`  ${S_BAR}  ${msg}`);
const logBar = () => console.log(`  ${S_BAR}`);

// ─── Prompt engine ───────────────────────────────────────────────────────────

function createRL() {
  return createInterface({ input: process.stdin, output: process.stdout });
}

async function prompt(rl, { label, hint = "", placeholder = "", required = false }) {
  const tag = required
    ? ` ${esc.red}*${esc.reset}`
    : "";

  // Build the description line
  const descParts = [];
  if (placeholder) descParts.push(`${esc.dim}${placeholder}${esc.reset}`);
  if (hint) descParts.push(`${esc.dim}press Enter for ${esc.reset}${esc.cyan}${hint}${esc.reset}`);

  // Print label
  console.log(`  ${S_RADIO_ON}  ${esc.bold}${label}${esc.reset}${tag}`);

  // Print description
  if (descParts.length) {
    for (const part of descParts) {
      console.log(`  ${S_BAR}  ${part}`);
    }
  }

  return new Promise((resolve) => {
    const ask = (showError = false) => {
      const errorSuffix = showError
        ? `  ${esc.red}${esc.bold}\u2190 required${esc.reset}`
        : "";

      rl.question(`  ${S_BAR}  ${esc.cyan}\u276F${esc.reset} `, (answer) => {
        const val = answer.trim();

        if (required && !val) {
          // Move up, clear the input line, re-prompt with error
          process.stdout.write(`${esc.up}${esc.clearLine}`);
          ask(true);
          return;
        }

        // Clear input line and rewrite with the final value (or default)
        const finalVal = val || hint;
        process.stdout.write(`${esc.up}${esc.clearLine}`);
        console.log(`  ${S_BAR}  ${esc.cyan}\u276F${esc.reset} ${esc.cyan}${finalVal}${esc.reset}`);
        logBar();

        resolve(finalVal);
      });

      // If showing error, append it to the prompt line
      if (showError) {
        process.stdout.write(errorSuffix);
      }
    };

    ask();
  });
}

async function confirmPrompt(rl, label = "Proceed?") {
  console.log(`  ${S_RADIO_ON}  ${esc.bold}${label}${esc.reset}`);

  return new Promise((resolve) => {
    rl.question(`  ${S_BAR}  ${esc.dim}Y${esc.reset}${esc.white}/${esc.reset}${esc.dim}n${esc.reset} ${esc.cyan}\u276F${esc.reset} `, (answer) => {
      const val = answer.trim().toLowerCase();
      const accepted = val === "" || val === "y" || val === "yes";

      process.stdout.write(`${esc.up}${esc.clearLine}`);
      console.log(`  ${S_BAR}  ${accepted ? `${esc.green}Yes${esc.reset}` : `${esc.yellow}No${esc.reset}`}`);
      logBar();

      resolve(accepted);
    });
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function snakeCase(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function ensureProtocol(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function pascalCase(prefix) {
  return prefix.split(/[_-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("_");
}

function mkdir(base, ...paths) {
  mkdirSync(join(base, ...paths), { recursive: true });
}

function write(base, filePath, content) {
  writeFileSync(join(base, filePath), content);
}

// ─── File generators ─────────────────────────────────────────────────────────

function genStyleCSS(cfg) {
  return `/*
Theme Name: ${cfg.name}
Theme URI: ${cfg.url}
Author: ${cfg.author}
Author URI: ${cfg.authorUrl}
Description: ${cfg.description}
Version: 1.0.0
Requires at least: 6.4
Tested up to: 6.7
Requires PHP: 8.0
License: GNU General Public License v2 or later
License URI: http://www.gnu.org/licenses/gpl-2.0.html
Text Domain: ${cfg.slug}
Tags: full-site-editing, custom-colors, custom-logo, editor-style
*/
`;
}

function genThemeJSON(cfg) {
  return JSON.stringify({
    $schema: "https://schemas.wp.org/wp/6.7/theme.json",
    version: 3,
    settings: {
      appearanceTools: true,
      color: {
        palette: [
          { slug: "primary", color: "#0073aa", name: "Primary" },
          { slug: "secondary", color: "#23282d", name: "Secondary" },
          { slug: "accent", color: "#00a0d2", name: "Accent" },
          { slug: "white", color: "#ffffff", name: "White" },
          { slug: "black", color: "#000000", name: "Black" },
        ],
      },
      typography: {
        fontFamilies: [
          { fontFamily: "system-ui, -apple-system, sans-serif", name: "System", slug: "system" },
        ],
        fontSizes: [
          { slug: "sm", size: "0.875rem", name: "Small" },
          { slug: "base", size: "1rem", name: "Base" },
          { slug: "lg", size: "1.125rem", name: "Large" },
          { slug: "xl", size: "1.25rem", name: "Extra Large" },
          { slug: "2xl", size: "1.5rem", name: "2X Large" },
        ],
      },
      layout: { contentSize: "800px", wideSize: "1200px" },
      spacing: { units: ["px", "em", "rem", "%", "vh", "vw"] },
    },
    styles: {
      typography: {
        fontFamily: "var(--wp--preset--font-family--system)",
        fontSize: "var(--wp--preset--font-size--base)",
        lineHeight: "1.7",
      },
      color: { background: "#ffffff", text: "#000000" },
      elements: {
        link: {
          color: { text: "inherit" },
          typography: { textDecoration: "none" },
          ":hover": { color: { text: "inherit" }, typography: { textDecoration: "none" } },
        },
      },
    },
    templateParts: [
      { name: "header", title: "Header", area: "header" },
      { name: "footer", title: "Footer", area: "footer" },
    ],
  }, null, 2) + "\n";
}

function genFunctionsPhp(cfg) {
  return `<?php
/**
 * ${cfg.name} — functions.php
 *
 * @package ${cfg.pascal}
 */

if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

require_once get_template_directory() . '/inc/class-${cfg.prefix}-theme.php';

${cfg.pascal}_Theme::instance();
`;
}

function genClassTheme(cfg) {
  return `<?php
/**
 * Main theme class — bootstraps all theme functionality.
 *
 * @package ${cfg.pascal}
 */

if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

final class ${cfg.pascal}_Theme {

\tprivate static ?self $instance = null;

\tpublic static function instance(): self {
\t\tif ( null === self::$instance ) {
\t\t\tself::$instance = new self();
\t\t}
\t\treturn self::$instance;
\t}

\tprivate function __construct() {
\t\t$this->define_constants();
\t\t$this->load_dependencies();
\t\t$this->register_hooks();
\t}

\tprivate function define_constants(): void {
\t\tdefine( '${cfg.constPrefix}_THEME_VERSION', wp_get_theme()->get( 'Version' ) );
\t\tdefine( '${cfg.constPrefix}_THEME_DIR', get_template_directory() );
\t\tdefine( '${cfg.constPrefix}_THEME_URI', get_template_directory_uri() );
\t}

\tprivate function load_dependencies(): void {
\t\trequire_once ${cfg.constPrefix}_THEME_DIR . '/inc/class-${cfg.prefix}-assets.php';
\t\trequire_once ${cfg.constPrefix}_THEME_DIR . '/inc/class-${cfg.prefix}-setup.php';
\t}

\tprivate function register_hooks(): void {
\t\t${cfg.pascal}_Setup::init();
\t\t${cfg.pascal}_Assets::init();
\t}
}
`;
}

function genClassSetup(cfg) {
  return `<?php
/**
 * Theme setup — registers supports, menus, image sizes.
 *
 * @package ${cfg.pascal}
 */

if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

final class ${cfg.pascal}_Setup {

\tpublic static function init(): void {
\t\tadd_action( 'after_setup_theme', [ __CLASS__, 'setup' ] );
\t}

\tpublic static function setup(): void {
\t\tload_theme_textdomain( '${cfg.slug}', ${cfg.constPrefix}_THEME_DIR . '/languages' );

\t\tadd_theme_support( 'wp-block-styles' );
\t\tadd_theme_support( 'editor-styles' );
\t\tadd_theme_support( 'responsive-embeds' );
\t\tadd_theme_support( 'title-tag' );
\t\tadd_theme_support( 'post-thumbnails' );
\t\tadd_theme_support( 'custom-logo', [
\t\t\t'height'      => 80,
\t\t\t'width'       => 200,
\t\t\t'flex-height' => true,
\t\t\t'flex-width'  => true,
\t\t] );

\t\tregister_nav_menus( [
\t\t\t'primary' => __( 'Primary Navigation', '${cfg.slug}' ),
\t\t\t'footer'  => __( 'Footer Navigation', '${cfg.slug}' ),
\t\t] );
\t}
}
`;
}

function genClassAssets(cfg) {
  return `<?php
/**
 * Asset enqueue — auto-detects Vite dev server for HMR,
 * falls back to production dist/ build.
 *
 * @package ${cfg.pascal}
 */

if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

final class ${cfg.pascal}_Assets {

\tprivate const DIST_DIR    = '/assets/dist';
\tprivate const VITE_HOST   = 'http://localhost';
\tprivate const VITE_PORT   = 5173;
\tprivate const ENTRY_POINT = 'src/main.js';

\tprivate static ?bool $vite_running = null;

\tpublic static function init(): void {
\t\tadd_action( 'wp_enqueue_scripts', [ __CLASS__, 'enqueue' ] );

\t\tif ( self::is_vite_dev() ) {
\t\t\tadd_filter( 'script_loader_tag', [ __CLASS__, 'add_module_type' ], 10, 2 );
\t\t}
\t}

\tpublic static function enqueue(): void {
\t\tif ( self::is_vite_dev() ) {
\t\t\tself::enqueue_vite_dev();
\t\t} else {
\t\t\tself::enqueue_production();
\t\t}
\t}

\tprivate static function is_vite_dev(): bool {
\t\tif ( self::$vite_running !== null ) {
\t\t\treturn self::$vite_running;
\t\t}

\t\tself::$vite_running = file_exists( ${cfg.constPrefix}_THEME_DIR . '/hot' );
\t\treturn self::$vite_running;
\t}

\tprivate static function enqueue_vite_dev(): void {
\t\t$dev_url = self::VITE_HOST . ':' . self::VITE_PORT;

\t\twp_enqueue_script(
\t\t\t'vite-client',
\t\t\t$dev_url . '/@vite/client',
\t\t\t[],
\t\t\tnull,
\t\t\tfalse
\t\t);

\t\twp_enqueue_script(
\t\t\t'${cfg.slug}-main',
\t\t\t$dev_url . '/' . self::ENTRY_POINT,
\t\t\t[],
\t\t\tnull,
\t\t\ttrue
\t\t);
\t}

\tprivate static function enqueue_production(): void {
\t\t$dist_uri = ${cfg.constPrefix}_THEME_URI . self::DIST_DIR;
\t\t$dist_dir = ${cfg.constPrefix}_THEME_DIR . self::DIST_DIR;

\t\t$css_file = $dist_dir . '/main.css';
\t\t$js_file  = $dist_dir . '/main.js';

\t\tif ( file_exists( $css_file ) ) {
\t\t\twp_enqueue_style(
\t\t\t\t'${cfg.slug}-main',
\t\t\t\t$dist_uri . '/main.css',
\t\t\t\t[],
\t\t\t\tfilemtime( $css_file )
\t\t\t);
\t\t}

\t\tif ( file_exists( $js_file ) ) {
\t\t\twp_enqueue_script(
\t\t\t\t'${cfg.slug}-main',
\t\t\t\t$dist_uri . '/main.js',
\t\t\t\t[],
\t\t\t\tfilemtime( $js_file ),
\t\t\t\t[ 'strategy' => 'defer', 'in_footer' => true ]
\t\t\t);
\t\t}
\t}

\tpublic static function add_module_type( string $tag, string $handle ): string {
\t\tif ( in_array( $handle, [ 'vite-client', '${cfg.slug}-main' ], true ) ) {
\t\t\treturn str_replace( '<script ', '<script type="module" ', $tag );
\t\t}
\t\treturn $tag;
\t}
}
`;
}

function genPackageJSON(cfg) {
  return JSON.stringify({
    name: cfg.snake,
    private: true,
    type: "module",
    scripts: {
      dev: "vite",
      build: "vite build && bun run bundle:folder",
      "build:zip": "vite build && bun run bundle:zip",
      "bundle:folder": `bun ./scripts/bundle.js`,
      "bundle:zip": `bun ./scripts/bundle.js --zip`,
      lint: "biome check .",
      "lint:fix": "biome check --fix .",
      format: "biome format --write .",
    },
    devDependencies: {
      "@biomejs/biome": "latest",
      "@tailwindcss/vite": "latest",
      tailwindcss: "latest",
      vite: "latest",
    },
  }, null, 2) + "\n";
}

function genBundleScript(cfg) {
  return `#!/usr/bin/env bun
/**
 * bundle.js — Creates a production-ready theme folder or zip.
 *
 * Usage:
 *   bun run bundle:folder    Creates ./${cfg.snake}/ with only production files
 *   bun run bundle:zip       Creates ./${cfg.snake}.zip
 */

import { cpSync, rmSync, mkdirSync, existsSync, readdirSync, statSync } from "fs";
import { join, resolve, relative } from "path";
import { execSync } from "child_process";

const ROOT = resolve(import.meta.dir, "..");
const THEME_NAME = "${cfg.snake}";
const OUT_DIR = join(ROOT, THEME_NAME);
const ZIP_FILE = join(ROOT, THEME_NAME + ".zip");
const IS_ZIP = process.argv.includes("--zip");

const INCLUDE = [
  "assets",
  "inc",
  "parts",
  "templates",
  "template-parts",
  "functions.php",
  "style.css",
  "theme.json",
];

const EXCLUDE_INSIDE_ASSETS = [
  "dist", // we'll handle dist explicitly — only include if it has files
];

// ── Clean previous output
if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true });
if (IS_ZIP && existsSync(ZIP_FILE)) rmSync(ZIP_FILE);

mkdirSync(OUT_DIR, { recursive: true });

// ── Copy production files
for (const entry of INCLUDE) {
  const src = join(ROOT, entry);
  if (!existsSync(src)) continue;

  const dest = join(OUT_DIR, entry);
  const stat = statSync(src);

  if (stat.isDirectory()) {
    cpSync(src, dest, { recursive: true });
  } else {
    cpSync(src, dest);
  }
}

// ── Remove source-only artifacts that might be inside copied dirs
const distDir = join(OUT_DIR, "assets", "dist");
if (!existsSync(distDir) || readdirSync(distDir).length === 0) {
  console.error("\\x1b[91mError:\\x1b[0m assets/dist/ is empty. Run \\x1b[96mbun run build\\x1b[0m first.");
  rmSync(OUT_DIR, { recursive: true });
  process.exit(1);
}

// ── Count files
function countFiles(dir) {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) count += countFiles(join(dir, entry.name));
    else count++;
  }
  return count;
}

const fileCount = countFiles(OUT_DIR);

if (IS_ZIP) {
  // ── Create zip
  try {
    // Use PowerShell on Windows, zip on Unix
    const isWin = process.platform === "win32";
    if (isWin) {
      execSync(
        \`powershell -NoProfile -Command "Compress-Archive -Path '\${OUT_DIR}\\\\*' -DestinationPath '\${ZIP_FILE}' -Force"\`,
        { stdio: "inherit" }
      );
    } else {
      execSync(\`cd "\${ROOT}" && zip -r "\${ZIP_FILE}" "\${THEME_NAME}"\`, { stdio: "inherit" });
    }

    // Clean up the folder after zipping
    rmSync(OUT_DIR, { recursive: true });

    console.log(\`\\n\\x1b[92m\\x1b[1m\\u2713\\x1b[0m \\x1b[1m\${THEME_NAME}.zip\\x1b[0m created (\\x1b[96m\${fileCount} files\\x1b[0m)\\n\`);
  } catch (err) {
    console.error("\\x1b[91mFailed to create zip:\\x1b[0m", err.message);
    process.exit(1);
  }
} else {
  console.log(\`\\n\\x1b[92m\\x1b[1m\\u2713\\x1b[0m \\x1b[1m\${THEME_NAME}/\\x1b[0m ready for deployment (\\x1b[96m\${fileCount} files\\x1b[0m)\\n\`);
}
`;
}

function genViteConfig(cfg) {
  return `import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';
import { writeFileSync, rmSync } from 'fs';

const hotFile = resolve(__dirname, 'hot');

export default defineConfig({
  plugins: [
    tailwindcss(),
    {
      name: '${cfg.slug}-hot-file',
      configureServer() {
        writeFileSync(hotFile, '');
      },
      buildEnd() {
        try { rmSync(hotFile); } catch {}
      },
    },
  ],
  server: {
    cors: true,
  },
  build: {
    outDir: resolve(__dirname, 'assets/dist'),
    emptyDirBeforeWrite: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'src/main.js'),
      },
      output: {
        entryFileNames: '[name].js',
        assetFileNames: '[name].[ext]',
      },
    },
  },
});
`;
}

function genBiomeJSON() {
  return JSON.stringify({
    $schema: "https://biomejs.dev/schemas/latest/schema.json",
    organizeImports: { enabled: true },
    linter: {
      enabled: true,
      rules: {
        recommended: true,
        complexity: { noForEach: "off" },
        suspicious: { noAssignInExpressions: "off" },
      },
    },
    formatter: {
      enabled: true,
      indentStyle: "space",
      indentWidth: 2,
      lineWidth: 100,
    },
    javascript: { formatter: { quoteStyle: "single", semicolons: "always" } },
    files: { ignore: ["node_modules", "assets/dist", "*.min.js", "*.min.css"] },
  }, null, 2) + "\n";
}

function genMainCSS() {
  return `@import "tailwindcss";

/* @theme {
  --font-heading: "Inter", sans-serif;
  --font-body: "Noto Sans JP", sans-serif;
} */

/* Custom styles below */
`;
}

function genMainJS() {
  return `import './main.css';

document.addEventListener('DOMContentLoaded', () => {
  // Theme initialization
});
`;
}

function genGitignore(cfg) {
  return `node_modules/
assets/dist/
hot
*.log
.DS_Store
Thumbs.db
.env
.env.*
.cache
*.tsbuildinfo

# Production bundles
${cfg.snake}/
${cfg.snake}.zip
`;
}

function genTemplateIndex() {
  return `<!-- wp:template-part {"slug":"header","area":"header"} /-->

<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
  <!-- wp:query {"queryId":1,"query":{"perPage":10,"pages":0,"offset":0,"postType":"post","order":"desc","orderBy":"date","inherit":true}} -->
  <div class="wp-block-query">
    <!-- wp:post-template -->
      <!-- wp:group {"style":{"spacing":{"padding":{"top":"var:preset|spacing|30","bottom":"var:preset|spacing|30"}}},"layout":{"type":"constrained"}} -->
      <div class="wp-block-group" style="padding-top:var(--wp--preset--spacing--30);padding-bottom:var(--wp--preset--spacing--30)">
        <!-- wp:post-title {"isLink":true} /-->
        <!-- wp:post-date /-->
        <!-- wp:post-excerpt /-->
      </div>
      <!-- /wp:group -->
    <!-- /wp:post-template -->
    <!-- wp:query-pagination {"layout":{"type":"flex","justifyContent":"center"}} -->
      <!-- wp:query-pagination-previous /-->
      <!-- wp:query-pagination-numbers /-->
      <!-- wp:query-pagination-next /-->
    <!-- /wp:query-pagination -->
  </div>
  <!-- /wp:query -->
</main>
<!-- /wp:group -->

<!-- wp:template-part {"slug":"footer","area":"footer"} /-->
`;
}

function genTemplatePage() {
  return `<!-- wp:template-part {"slug":"header","area":"header"} /-->

<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
  <!-- wp:group {"style":{"spacing":{"padding":{"top":"var:preset|spacing|50","bottom":"var:preset|spacing|50"}}},"layout":{"type":"constrained"}} -->
  <div class="wp-block-group" style="padding-top:var(--wp--preset--spacing--50);padding-bottom:var(--wp--preset--spacing--50)">
    <!-- wp:post-title {"level":1} /-->
    <!-- wp:post-content {"layout":{"type":"constrained"}} /-->
  </div>
  <!-- /wp:group -->
</main>
<!-- /wp:group -->

<!-- wp:template-part {"slug":"footer","area":"footer"} /-->
`;
}

function genTemplateSingle() {
  return `<!-- wp:template-part {"slug":"header","area":"header"} /-->

<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
  <!-- wp:group {"style":{"spacing":{"padding":{"top":"var:preset|spacing|50","bottom":"var:preset|spacing|50"}}},"layout":{"type":"constrained"}} -->
  <div class="wp-block-group" style="padding-top:var(--wp--preset--spacing--50);padding-bottom:var(--wp--preset--spacing--50)">
    <!-- wp:post-title {"level":1} /-->
    <!-- wp:post-date /-->
    <!-- wp:post-content {"layout":{"type":"constrained"}} /-->
  </div>
  <!-- /wp:group -->
</main>
<!-- /wp:group -->

<!-- wp:template-part {"slug":"footer","area":"footer"} /-->
`;
}

function genTemplate404() {
  return `<!-- wp:template-part {"slug":"header","area":"header"} /-->

<!-- wp:group {"tagName":"main","layout":{"type":"constrained"}} -->
<main class="wp-block-group">
  <!-- wp:group {"style":{"spacing":{"padding":{"top":"var:preset|spacing|50","bottom":"var:preset|spacing|50"}}},"layout":{"type":"constrained"}} -->
  <div class="wp-block-group" style="padding-top:var(--wp--preset--spacing--50);padding-bottom:var(--wp--preset--spacing--50)">
    <!-- wp:heading {"level":1} -->
    <h1 class="wp-block-heading">Page Not Found</h1>
    <!-- /wp:heading -->
    <!-- wp:paragraph -->
    <p>The page you are looking for does not exist.</p>
    <!-- /wp:paragraph -->
  </div>
  <!-- /wp:group -->
</main>
<!-- /wp:group -->

<!-- wp:template-part {"slug":"footer","area":"footer"} /-->
`;
}

function genPartHeader() {
  return `<!-- wp:group {"tagName":"header","style":{"border":{"bottom":{"color":"#e5e7eb","width":"1px"}},"spacing":{"padding":{"top":"1rem","bottom":"1rem","left":"2rem","right":"2rem"}},"color":{"background":"#ffffff"}},"layout":{"type":"constrained"}} -->
<header class="wp-block-group has-background" style="background-color:#ffffff;border-bottom-color:#e5e7eb;border-bottom-width:1px;padding-top:1rem;padding-bottom:1rem;padding-left:2rem;padding-right:2rem">
  <!-- wp:group {"layout":{"type":"flex","justifyContent":"space-between","flexWrap":"nowrap"}} -->
  <div class="wp-block-group">
    <!-- wp:site-logo {"width":120} /-->
    <!-- wp:navigation {"layout":{"type":"flex","justifyContent":"right"},"style":{"typography":{"fontSize":"0.875rem","fontStyle":"normal","fontWeight":"600"}}} /-->
  </div>
  <!-- /wp:group -->
</header>
<!-- /wp:group -->
`;
}

function genPartFooter() {
  return `<!-- wp:group {"tagName":"footer","style":{"color":{"background":"#23282d","text":"#ffffff"},"spacing":{"padding":{"top":"3rem","bottom":"3rem","left":"2rem","right":"2rem"}}},"layout":{"type":"constrained"}} -->
<footer class="wp-block-group has-text-color has-background" style="background-color:#23282d;color:#ffffff;padding-top:3rem;padding-bottom:3rem;padding-left:2rem;padding-right:2rem">
  <!-- wp:group {"layout":{"type":"flex","justifyContent":"space-between","flexWrap":"wrap"}} -->
  <div class="wp-block-group">
    <!-- wp:site-logo {"width":120} /-->
    <!-- wp:paragraph {"style":{"typography":{"fontSize":"0.75rem"}}} -->
    <p style="font-size:0.75rem">All Rights Reserved.</p>
    <!-- /wp:paragraph -->
  </div>
  <!-- /wp:group -->
</footer>
<!-- /wp:group -->
`;
}

function genReadme(cfg) {
  return `# ${cfg.name}

${cfg.description}

Scaffolded with [create-wp-theme](https://www.npmjs.com/package/@i.sangam/create-wp-theme) — WordPress FSE + Vite + Tailwind v4 + Biome.

## Prerequisites

- [Bun](https://bun.sh/) v1+
- PHP 8.0+
- WordPress 6.4+

## Getting started

\`\`\`bash
bun install
bun run dev
\`\`\`

Open your WordPress site in the browser. Vite serves CSS/JS with instant hot reload — edit \`src/main.css\` or \`src/main.js\` and changes appear without a page refresh. No manual switching between dev and production mode; a \`hot\` file handles it automatically.

## Scripts

| Command              | What it does                                              |
|----------------------|-----------------------------------------------------------|
| \`bun run dev\`        | Start Vite dev server with hot module replacement         |
| \`bun run build\`      | Compile CSS/JS and create \`${cfg.snake}/\` deploy folder     |
| \`bun run build:zip\`  | Compile CSS/JS and create \`${cfg.snake}.zip\` for upload     |
| \`bun run lint\`       | Check code for errors with Biome                          |
| \`bun run lint:fix\`   | Check and auto-fix issues with Biome                      |
| \`bun run format\`     | Format code with Biome                                    |

## Project structure

\`\`\`
${cfg.snake}/
├── assets/
│   ├── dist/                          Compiled CSS + JS (Vite output)
│   └── fonts/                         Self-hosted WOFF2 font files
├── inc/
│   ├── class-${cfg.prefix}-theme.php        Singleton bootstrap, constants, loader
│   ├── class-${cfg.prefix}-setup.php        Theme supports, nav menus, custom logo
│   └── class-${cfg.prefix}-assets.php       Asset enqueue with auto HMR detection
├── parts/                             FSE block template parts (header, footer)
├── templates/                         FSE block templates (index, page, single, 404)
├── template-parts/common/             Shared PHP partials
├── scripts/bundle.js                  Production bundler (folder + zip)
├── src/
│   ├── main.css                       Tailwind CSS source + custom styles
│   └── main.js                        JS entry point (imports CSS)
├── functions.php                      Entry point — loads class bootstrap
├── style.css                          Theme metadata (name, version, etc.)
├── theme.json                         FSE config: colors, fonts, layout, spacing
├── vite.config.js                     Vite + Tailwind plugin + hot file
└── biome.json                         Linter + formatter rules
\`\`\`

## Where to edit

| What you want to change              | File                                         |
|--------------------------------------|----------------------------------------------|
| Styles (Tailwind + custom CSS)       | \`src/main.css\`                               |
| JavaScript                          | \`src/main.js\`                                |
| Theme colors, fonts, spacing, layout | \`theme.json\`                                 |
| Block templates                      | \`templates/*.html\`                           |
| Block header / footer                | \`parts/header.html\`, \`parts/footer.html\`     |
| PHP template parts                   | \`template-parts/**/*.php\`                    |
| Theme supports, menus, logo          | \`inc/class-${cfg.prefix}-setup.php\`              |
| Asset loading logic                  | \`inc/class-${cfg.prefix}-assets.php\`             |
| Linting / formatting rules           | \`biome.json\`                                 |

## Production

\`\`\`bash
# Creates ./${cfg.snake}/ folder — copy this to your server
bun run build

# Creates ./${cfg.snake}.zip — upload via wp-admin > Themes > Add New
bun run build:zip
\`\`\`

Both commands compile assets first, then package **only production files**:

| Included                          | Excluded                            |
|-----------------------------------|-------------------------------------|
| \`assets/\` (dist + fonts)          | \`node_modules/\`                     |
| \`inc/\` (PHP classes)              | \`src/\` (source CSS/JS)              |
| \`parts/\` (block parts)            | \`scripts/\` (build tooling)          |
| \`templates/\` (block templates)    | \`package.json\`, \`bun.lock\`          |
| \`template-parts/\`                 | \`vite.config.js\`, \`biome.json\`      |
| \`functions.php\`                   | \`.gitignore\`, \`README.md\`, \`hot\`    |
| \`style.css\`, \`theme.json\`         |                                     |

## How auto HMR works

\`bun run dev\` creates a \`hot\` file. PHP detects it and loads assets from Vite's dev server (\`localhost:5173\`). When you stop Vite, the file is removed and assets load from \`assets/dist/\` instead. No code changes needed.

## Adding custom fonts

1. Place \`.woff2\` files in \`assets/fonts/\`
2. Register in \`theme.json\` under \`settings.typography.fontFamilies\` with \`fontFace\` entries pointing to \`file:./assets/fonts/...\`
3. Add to Tailwind via \`@theme\` block in \`src/main.css\`

## Adding custom page templates

For pages needing PHP logic (sliders, API data, etc.):

1. Create a PHP file at theme root (e.g. \`front-page.php\`)
2. Add partials in \`template-parts/\`
3. Enqueue page-specific assets conditionally in \`class-${cfg.prefix}-assets.php\`

## PHP architecture

\`\`\`
functions.php → ${cfg.pascal}_Theme (singleton)
                  ├── ${cfg.pascal}_Setup   → supports, menus, logo
                  └── ${cfg.pascal}_Assets  → auto HMR, enqueue
\`\`\`

To add new functionality, create a class in \`inc/\`, require it in \`class-${cfg.prefix}-theme.php\`, and call its \`init()\` method.

## Constants

| Constant                          | Value                          |
|-----------------------------------|--------------------------------|
| \`${cfg.constPrefix}_THEME_VERSION\`     | Theme version from \`style.css\`  |
| \`${cfg.constPrefix}_THEME_DIR\`         | Absolute path to theme root    |
| \`${cfg.constPrefix}_THEME_URI\`         | URL to theme root              |
`;
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const rl = createRL();

  // ── Header
  console.log();
  console.log(`  ${S_CORNER_TL}  ${esc.cyan}${esc.bold}create-wp-theme${esc.reset}`);
  console.log(`  ${S_BAR}  ${esc.dim}WordPress FSE  \u2022  Vite  \u2022  Tailwind v4  \u2022  Biome${esc.reset}`);
  logBar();

  // ── 1. Theme name (required)
  const name = await prompt(rl, {
    label: "Theme name",
    placeholder: "e.g. Flavor starter, flavor starter",
    required: true,
  });

  const defaultSnake = snakeCase(name);
  const defaultPrefix = defaultSnake.split("_")[0];

  // ── 2. Theme slug (optional)
  const snake = await prompt(rl, {
    label: "Theme slug",
    hint: defaultSnake,
    placeholder: `e.g. flavor_starter \u2192 folder: /flavor_starter, text-domain: flavor-starter`,
  });

  const slug = snake.replace(/_/g, "-");

  // ── 3. Function prefix (optional)
  const prefix = await prompt(rl, {
    label: "Function prefix",
    hint: defaultPrefix,
    placeholder: `e.g. ${defaultPrefix} \u2192 ${pascalCase(defaultPrefix)}_Theme, ${defaultPrefix.toUpperCase()}_THEME_DIR`,
  });

  const pascal = pascalCase(prefix);
  const constPrefix = prefix.toUpperCase();

  // ── 4. Theme URL (optional)
  const url = ensureProtocol(await prompt(rl, {
    label: "Theme URL",
    placeholder: "e.g. example.com \u2192 https:// added automatically",
  }));

  // ── 5. Author (optional)
  const author = await prompt(rl, {
    label: "Author",
    placeholder: "e.g. John Doe, Starter Inc.",
  });

  // ── 6. Author URL (optional)
  const authorUrl = ensureProtocol(await prompt(rl, {
    label: "Author URL",
    hint: url || "",
    placeholder: "e.g. johndoe.com \u2192 https:// added automatically",
  }));

  // ── 7. Description (optional)
  const description = await prompt(rl, {
    label: "Description",
    hint: `${name} \u2014 FSE WordPress theme`,
    placeholder: "e.g. A minimal starter theme for client projects",
  });

  // ── 8. Destination (optional)
  const dest = await prompt(rl, {
    label: "Destination",
    hint: ".",
    placeholder: `e.g. ./wp-content/themes \u2192 creates ./${snake}/ inside it`,
  });

  const themeDir = resolve(join(dest, snake));
  const displayDir = dest === "." ? `./${snake}/` : `${dest}/${snake}/`;

  // ── Summary
  console.log(`  ${S_RADIO_OFF}  ${esc.bold}Summary${esc.reset}`);
  log();
  log(`${esc.dim}Theme${esc.reset}         ${esc.white}${name}${esc.reset}`);
  log(`${esc.dim}Directory${esc.reset}     ${esc.cyan}${displayDir}${esc.reset}`);
  log(`${esc.dim}Slug${esc.reset}          ${slug}`);
  log(`${esc.dim}Prefix${esc.reset}        ${prefix} ${esc.dim}\u2192${esc.reset} ${esc.cyan}${pascal}_Theme${esc.reset}`);
  log(`${esc.dim}Constants${esc.reset}     ${constPrefix}_THEME_DIR${esc.dim},${esc.reset} ${constPrefix}_THEME_URI`);
  log(`${esc.dim}Text Domain${esc.reset}   ${slug}`);
  if (author) log(`${esc.dim}Author${esc.reset}        ${author}${authorUrl ? ` ${esc.dim}(${authorUrl})${esc.reset}` : ""}`);
  if (description) log(`${esc.dim}Description${esc.reset}   ${description}`);
  logBar();

  // ── Confirm
  const proceed = await confirmPrompt(rl, "Create this theme?");
  rl.close();

  if (!proceed) {
    console.log(`  ${S_CORNER_BL}  ${esc.yellow}Cancelled.${esc.reset}`);
    console.log();
    process.exit(0);
  }

  if (existsSync(themeDir)) {
    console.log(`  ${S_BAR}  ${esc.red}${esc.bold}Error:${esc.reset} Directory "${displayDir}" already exists.`);
    console.log(`  ${S_CORNER_BL}`);
    console.log();
    process.exit(1);
  }

  const cfg = { name, slug, snake, prefix, pascal, constPrefix, url, author, authorUrl, description };

  // ── Scaffold
  console.log(`  ${S_RADIO_OFF}  ${esc.bold}Scaffolding${esc.reset}`);
  log();

  mkdir(themeDir);
  mkdir(themeDir, "assets", "dist");
  mkdir(themeDir, "assets", "fonts");
  mkdir(themeDir, "inc");
  mkdir(themeDir, "parts");
  mkdir(themeDir, "templates");
  mkdir(themeDir, "template-parts", "common");
  mkdir(themeDir, "src");
  mkdir(themeDir, "scripts");
  log(`${S_CHECK} Created directories`);

  write(themeDir, "style.css",                      genStyleCSS(cfg));
  write(themeDir, "theme.json",                     genThemeJSON(cfg));
  write(themeDir, "functions.php",                  genFunctionsPhp(cfg));
  write(themeDir, `inc/class-${prefix}-theme.php`,  genClassTheme(cfg));
  write(themeDir, `inc/class-${prefix}-setup.php`,  genClassSetup(cfg));
  write(themeDir, `inc/class-${prefix}-assets.php`, genClassAssets(cfg));
  write(themeDir, "package.json",                   genPackageJSON(cfg));
  write(themeDir, "vite.config.js",                 genViteConfig(cfg));
  write(themeDir, "biome.json",                     genBiomeJSON());
  write(themeDir, "scripts/bundle.js",              genBundleScript(cfg));
  write(themeDir, "src/main.css",                   genMainCSS());
  write(themeDir, "src/main.js",                    genMainJS());
  write(themeDir, ".gitignore",                     genGitignore(cfg));
  write(themeDir, "templates/index.html",           genTemplateIndex());
  write(themeDir, "templates/page.html",            genTemplatePage());
  write(themeDir, "templates/single.html",          genTemplateSingle());
  write(themeDir, "templates/404.html",             genTemplate404());
  write(themeDir, "parts/header.html",              genPartHeader());
  write(themeDir, "parts/footer.html",              genPartFooter());
  write(themeDir, "README.md",                      genReadme(cfg));
  log(`${S_CHECK} Written theme files`);

  log();
  log(`${esc.dim}Installing dependencies...${esc.reset}`);
  execSync("bun install", { cwd: themeDir, stdio: "inherit" });
  log(`${S_CHECK} Dependencies installed`);

  log();
  log(`${esc.dim}Building...${esc.reset}`);
  execSync("bun run build", { cwd: themeDir, stdio: "inherit" });
  log(`${S_CHECK} Initial build complete`);

  logBar();

  // ── Done
  console.log(`  ${S_CORNER_BL}  ${esc.green}${esc.bold}Done!${esc.reset} Theme created at ${esc.cyan}${displayDir}${esc.reset}`);
  console.log();
  console.log(`  ${esc.dim}Next steps:${esc.reset}`);
  console.log(`  ${esc.cyan}cd ${displayDir}${esc.reset}`);
  console.log(`  ${esc.cyan}bun run dev${esc.reset}        ${esc.dim}Start developing with hot reload${esc.reset}`);
  console.log(`  ${esc.cyan}bun run build${esc.reset}      ${esc.dim}Build + create deploy folder${esc.reset}`);
  console.log(`  ${esc.cyan}bun run build:zip${esc.reset}  ${esc.dim}Build + create deploy zip${esc.reset}`);
  console.log(`  ${esc.cyan}bun run lint${esc.reset}       ${esc.dim}Lint with Biome${esc.reset}`);
  console.log();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
