#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '../src');
let errorCount = 0;

function lint(dir) {
  const files = fs.readdirSync(dir);

  files.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory() && file !== 'node_modules') {
      lint(filePath);
    } else if (file.endsWith('.js')) {
      try {
        const code = fs.readFileSync(filePath, 'utf-8');
        // Attempt to parse - if it throws, the file has syntax errors
        new Function(code);
        console.log(`✓ ${path.relative(srcDir, filePath)}`);
      } catch (err) {
        console.error(`✗ ${path.relative(srcDir, filePath)}: ${err.message}`);
        errorCount++;
      }
    }
  });
}

console.log('🔍 Linting JavaScript files in src/...\n');
lint(srcDir);

if (errorCount > 0) {
  console.error(`\n❌ Found ${errorCount} file(s) with syntax errors`);
  process.exit(1);
} else {
  console.log('\n✅ All files passed syntax validation');
  process.exit(0);
}
