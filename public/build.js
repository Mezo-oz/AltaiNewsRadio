/**
 * Build Script for AIE Frontend
 * Bundles and minifies JavaScript modules
 * 
 * Usage:
 *   node build.js         - Build once
 *   node build.js --watch - Watch for changes
 */

const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const isWatch = process.argv.includes('--watch');

async function build() {
  try {
    const result = await esbuild.build({
      entryPoints: ['js/app-modular.js'],
      bundle: true,
      minify: true,
      sourcemap: true,
      format: 'esm',
      target: ['es2020'],
      outfile: 'js/app.bundle.min.js',
      external: [
        'https://www.gstatic.com/firebasejs/*',
        'maplibregl'
      ],
      define: {
        'process.env.NODE_ENV': '"production"'
      },
      metafile: true
    });
    
    // Log bundle size
    const stats = fs.statSync('js/app.bundle.min.js');
    const sizeKB = (stats.size / 1024).toFixed(1);
    
    console.log(`✅ Bundle created: js/app.bundle.min.js (${sizeKB} KB)`);
    
    // Log what was included
    if (result.metafile) {
      const inputs = Object.keys(result.metafile.inputs);
      console.log(`   Included ${inputs.length} files`);
    }
    
    return result;
    
  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

async function watch() {
  const ctx = await esbuild.context({
    entryPoints: ['js/app-modular.js'],
    bundle: true,
    minify: false, // Don't minify in watch mode for faster builds
    sourcemap: true,
    format: 'esm',
    target: ['es2020'],
    outfile: 'js/app.bundle.js',
    external: [
      'https://www.gstatic.com/firebasejs/*',
      'maplibregl'
    ]
  });
  
  console.log('👀 Watching for changes...');
  await ctx.watch();
}

// Run
if (isWatch) {
  watch();
} else {
  build();
}
