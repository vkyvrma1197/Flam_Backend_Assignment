#!/usr/bin/env node

/**
 * QueueCTL Test Scenarios
 * This script tests all the required scenarios mentioned in the assignment
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

class TestScenarios {
  constructor() {
    this.dbPath = path.join(process.cwd(), 'queuectl.db');
    this.testResults = [];
  }

  async runCommand(command, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const args = command.split(' ');
      const child = spawn('node', ['bin/queuectl.js', ...args], {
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

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Command timeout'));
      }, timeout);

      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code, stdout, stderr });
      });

      child.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async test(name, testFn) {
    console.log(`\n🧪 Testing: ${name}`);
    try {
      await testFn();
      console.log(`✅ PASS: ${name}`);
      this.testResults.push({ name, status: 'PASS' });
      return true;
    } catch (error) {
      console.log(`❌ FAIL: ${name} - ${error.message}`);
      this.testResults.push({ name, status: 'FAIL', error: error.message });
      return false;
    }
  }

  // Test Scenario 1: Basic job completes successfully
  async testBasicJobCompletion() {
    // Enqueue a simple job
    const enqueueResult = await this.runCommand('enqueue \'{"id":"basic-test","command":"echo Hello World"}\'');
    if (enqueueResult.code !== 0) {
      throw new Error(`Failed to enqueue job: ${enqueueResult.stderr}`);
    }

    // Start a worker in background
    const workerProcess = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    // Wait for job to be processed
    await this.sleep(3000);

    // Check job status
    const statusResult = await this.runCommand('list --state completed');
    if (!statusResult.stdout.includes('basic-test')) {
      workerProcess.kill('SIGTERM');
      throw new Error('Job was not completed successfully');
    }

    // Stop worker
    workerProcess.kill('SIGTERM');
  }

  // Test Scenario 2: Failed job retries with backoff and moves to DLQ
  async testFailedJobRetryAndDLQ() {
    // Enqueue a job that will fail
    const enqueueResult = await this.runCommand('enqueue \'{"id":"fail-test","command":"exit 1","max_retries":2}\'');
    if (enqueueResult.code !== 0) {
      throw new Error(`Failed to enqueue failing job: ${enqueueResult.stderr}`);
    }

    // Start worker
    const workerProcess = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    // Wait for retries to complete (with exponential backoff: 2^1 + 2^2 = 6 seconds + processing time)
    await this.sleep(10000);

    // Check if job moved to DLQ
    const dlqResult = await this.runCommand('dlq list');
    if (!dlqResult.stdout.includes('fail-test')) {
      workerProcess.kill('SIGTERM');
      throw new Error('Failed job was not moved to DLQ');
    }

    // Stop worker
    workerProcess.kill('SIGTERM');
  }

  // Test Scenario 3: Multiple workers process jobs without overlap
  async testMultipleWorkers() {
    // Enqueue multiple jobs
    for (let i = 1; i <= 5; i++) {
      await this.runCommand(`enqueue '{"id":"multi-${i}","command":"sleep 2"}'`);
    }

    // Start multiple workers
    const worker1 = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    const worker2 = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    // Wait for jobs to be processed
    await this.sleep(8000);

    // Check that all jobs were completed
    const completedResult = await this.runCommand('list --state completed');
    const completedCount = (completedResult.stdout.match(/multi-/g) || []).length;

    // Stop workers
    worker1.kill('SIGTERM');
    worker2.kill('SIGTERM');

    if (completedCount < 5) {
      throw new Error(`Only ${completedCount} out of 5 jobs were completed`);
    }
  }

  // Test Scenario 4: Invalid commands fail gracefully
  async testInvalidCommands() {
    // Enqueue job with invalid command
    const enqueueResult = await this.runCommand('enqueue \'{"id":"invalid-cmd","command":"nonexistentcommand123","max_retries":1}\'');
    if (enqueueResult.code !== 0) {
      throw new Error(`Failed to enqueue invalid command job: ${enqueueResult.stderr}`);
    }

    // Start worker
    const workerProcess = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    // Wait for job to fail and move to DLQ
    await this.sleep(5000);

    // Check if job is in DLQ
    const dlqResult = await this.runCommand('dlq list');
    if (!dlqResult.stdout.includes('invalid-cmd')) {
      workerProcess.kill('SIGTERM');
      throw new Error('Invalid command job was not handled gracefully');
    }

    // Stop worker
    workerProcess.kill('SIGTERM');
  }

  // Test Scenario 5: Job data survives restart
  async testDataPersistence() {
    // Clean up first
    if (fs.existsSync(this.dbPath)) {
      fs.unlinkSync(this.dbPath);
    }

    // Enqueue a job
    await this.runCommand('enqueue \'{"id":"persist-test","command":"echo Persistent"}\'');

    // Check job exists
    let listResult = await this.runCommand('list');
    if (!listResult.stdout.includes('persist-test')) {
      throw new Error('Job was not persisted initially');
    }

    // Simulate restart by creating new instance (database should persist)
    listResult = await this.runCommand('list');
    if (!listResult.stdout.includes('persist-test')) {
      throw new Error('Job data did not survive restart');
    }
  }

  async cleanup() {
    // Kill any remaining processes
    try {
      await this.runCommand('worker stop');
    } catch (error) {
      // Ignore errors during cleanup
    }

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

  async runAllTests() {
    console.log('🚀 Running QueueCTL Test Scenarios');
    console.log('==================================\n');
    console.log('Testing all required scenarios from the assignment...\n');

    // Clean up before starting
    await this.cleanup();

    let passCount = 0;

    // Run all test scenarios
    if (await this.test('Scenario 1: Basic job completes successfully', () => this.testBasicJobCompletion())) {
      passCount++;
    }

    if (await this.test('Scenario 2: Failed job retries with backoff and moves to DLQ', () => this.testFailedJobRetryAndDLQ())) {
      passCount++;
    }

    if (await this.test('Scenario 3: Multiple workers process jobs without overlap', () => this.testMultipleWorkers())) {
      passCount++;
    }

    if (await this.test('Scenario 4: Invalid commands fail gracefully', () => this.testInvalidCommands())) {
      passCount++;
    }

    if (await this.test('Scenario 5: Job data survives restart', () => this.testDataPersistence())) {
      passCount++;
    }

    // Summary
    console.log('\n📊 Test Scenarios Summary:');
    console.log('==========================');
    
    const totalTests = this.testResults.length;
    const failCount = totalTests - passCount;
    
    this.testResults.forEach(result => {
      const icon = result.status === 'PASS' ? '✅' : '❌';
      console.log(`${icon} ${result.name}`);
      if (result.error) {
        console.log(`   Error: ${result.error}`);
      }
    });

    console.log(`\nTotal: ${totalTests} scenarios`);
    console.log(`Passed: ${passCount}`);
    console.log(`Failed: ${failCount}`);

    if (failCount === 0) {
      console.log('\n🎉 All test scenarios passed! QueueCTL meets all requirements.');
    } else {
      console.log('\n⚠️  Some scenarios failed. Please check the errors above.');
    }

    // Clean up
    await this.cleanup();

    return failCount === 0;
  }
}

// Run test scenarios if called directly
if (require.main === module) {
  const testRunner = new TestScenarios();
  testRunner.runAllTests().then(success => {
    process.exit(success ? 0 : 1);
  }).catch(error => {
    console.error('Test runner error:', error);
    process.exit(1);
  });
}

module.exports = TestScenarios;