#!/usr/bin/env node

// This is the main entry point for the QueueCTL system
// It can be used for programmatic access or testing

const QueueCTL = require('./queuectl');

module.exports = QueueCTL;

// If run directly, show usage information
if (require.main === module) {
  console.log('QueueCTL - CLI-based Background Job Queue System');
  console.log('');
  console.log('Usage:');
  console.log('  Use the CLI: queuectl --help');
  console.log('  Or require in code: const QueueCTL = require("./src/queuectl")');
  console.log('');
  console.log('For more information, see README.md');
}