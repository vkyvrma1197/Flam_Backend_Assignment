#!/usr/bin/env node

/**
 * QueueCTL Validation Script
 * This script validates the core functionality of the QueueCTL system
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

class QueueCTLValidator {
  constructor() {
    this.testResults = [];
    this.dbPath = path.join(process.cwd(), 'queuectl.db');
  }

  async runCommand(command, args = []) {
    return new Promise((resolve, reject) => {
      const child = spawn('node', ['bin/queuectl.js', ...command.split(' '), ...args], {
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        resolve({ code, stdout, stderr });
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  async test(name, testFn) {
    console.log(`\n🧪 Testing: ${name}`);
    try {
      await testFn();
      console.log(`✅ PASS: ${name}`);
      this.testResults.push({ name, status: 'PASS' });
    } catch (error) {
      console.log(`❌ FAIL: ${name} - ${error.message}`);
      this.testResults.push({ name, status: 'FAIL', error: error.message });
    }
  }

  async validateEnqueue() {
    const result = await this.runCommand('enqueue', ['{"id":"test1","command":"echo Hello"}']);
    if (result.code !== 0) {
      throw new Error(`Enqueue failed with code ${result.code}: ${result.stderr}`);
    }
    if (!result.stdout.includes('Job enqueued successfully')) {
      throw new Error('Enqueue success message not found');
    }
  }

  async validateStatus() {
    const result = await this.runCommand('status');
    if (result.code !== 0) {
      throw new Error(`Status failed with code ${result.code}: ${result.stderr}`);
    }
    if (!result.stdout.includes('QueueCTL Status')) {
      throw new Error('Status output format incorrect');
    }
  }

  async validateList() {
    const result = await this.runCommand('list');
    if (result.code !== 0) {
      throw new Error(`List failed with code ${result.code}: ${result.stderr}`);
    }
    if (!result.stdout.includes('Jobs')) {
      throw new Error('List output format incorrect');
    }
  }

  async validateConfig() {
    // Set config
    let result = await this.runCommand('config set max-retries 5');
    if (result.code !== 0) {
      throw new Error(`Config set failed: ${result.stderr}`);
    }

    // Get config
    result = await this.runCommand('config get max-retries');
    if (result.code !== 0) {
      throw new Error(`Config get failed: ${result.stderr}`);
    }
    if (!result.stdout.includes('max-retries: 5')) {
      throw new Error('Config value not set correctly');
    }
  }

  async validateDLQ() {
    const result = await this.runCommand('dlq list');
    if (result.code !== 0) {
      throw new Error(`DLQ list failed with code ${result.code}: ${result.stderr}`);
    }
  }

  async validatePersistence() {
    // Check if database file exists
    if (!fs.existsSync(this.dbPath)) {
      throw new Error('Database file not created');
    }

    // Check if database has content
    const stats = fs.statSync(this.dbPath);
    if (stats.size === 0) {
      throw new Error('Database file is empty');
    }
  }

  async validateFailedJob() {
    // Enqueue a job that will fail
    const result = await this.runCommand('enqueue', ['{"id":"fail-test","command":"exit 1","max_retries":1}']);
    if (result.code !== 0) {
      throw new Error(`Failed job enqueue failed: ${result.stderr}`);
    }
  }

  async cleanup() {
    // Clean up test database
    if (fs.existsSync(this.dbPath)) {
      try {
        fs.unlinkSync(this.dbPath);
        console.log('\n🧹 Cleaned up test database');
      } catch (error) {
        console.log(`⚠️  Could not clean up database: ${error.message}`);
      }
    }
  }

  async run() {
    console.log('🚀 Starting QueueCTL Validation Tests\n');
    console.log('This script will validate core QueueCTL functionality...\n');

    // Clean up any existing test data
    await this.cleanup();

    // Run validation tests
    await this.test('Job Enqueue', () => this.validateEnqueue());
    await this.test('Status Command', () => this.validateStatus());
    await this.test('List Command', () => this.validateList());
    await this.test('Configuration Management', () => this.validateConfig());
    await this.test('Dead Letter Queue', () => this.validateDLQ());
    await this.test('Data Persistence', () => this.validatePersistence());
    await this.test('Failed Job Handling', () => this.validateFailedJob());

    // Summary
    console.log('\n📊 Test Results Summary:');
    console.log('========================');
    
    const passed = this.testResults.filter(r => r.status === 'PASS').length;
    const failed = this.testResults.filter(r => r.status === 'FAIL').length;
    
    this.testResults.forEach(result => {
      const icon = result.status === 'PASS' ? '✅' : '❌';
      console.log(`${icon} ${result.name}`);
      if (result.error) {
        console.log(`   Error: ${result.error}`);
      }
    });

    console.log(`\nTotal: ${this.testResults.length} tests`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);

    if (failed === 0) {
      console.log('\n🎉 All tests passed! QueueCTL is working correctly.');
    } else {
      console.log('\n⚠️  Some tests failed. Please check the errors above.');
    }

    // Clean up
    await this.cleanup();

    return failed === 0;
  }
}

// Run validation if called directly
if (require.main === module) {
  const validator = new QueueCTLValidator();
  validator.run().then(success => {
    process.exit(success ? 0 : 1);
  }).catch(error => {
    console.error('Validation script error:', error);
    process.exit(1);
  });
}

module.exports = QueueCTLValidator;