#!/usr/bin/env node

/**
 * QueueCTL Demo Script
 * This script demonstrates all the features of QueueCTL in a live demo
 */

const { spawn } = require('child_process');
const chalk = require('chalk');

class QueueCTLDemo {
  constructor() {
    this.step = 1;
  }

  log(message) {
    console.log(chalk.blue(`\n[Step ${this.step++}] ${message}`));
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async runCommand(command, description) {
    console.log(chalk.yellow(`\n💻 Running: queuectl ${command}`));
    if (description) {
      console.log(chalk.gray(`   ${description}`));
    }
    
    return new Promise((resolve, reject) => {
      const args = command.split(' ');
      const child = spawn('node', ['bin/queuectl.js', ...args], {
        stdio: 'inherit'
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Command failed with code ${code}`));
        }
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  async startWorkerInBackground() {
    console.log(chalk.yellow('\n💻 Starting worker in background...'));
    
    const worker = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    // Give worker time to start
    await this.sleep(2000);
    
    return worker;
  }

  async runDemo() {
    console.log(chalk.bold.green('\n🎬 QueueCTL Live Demo'));
    console.log(chalk.bold.green('====================\n'));
    console.log('This demo will showcase all QueueCTL features...\n');

    try {
      // Step 1: Show help
      this.log('Show QueueCTL help and available commands');
      await this.runCommand('--help', 'Display all available commands');
      await this.sleep(2000);

      // Step 2: Check initial status
      this.log('Check initial system status');
      await this.runCommand('status', 'Show current job counts and worker status');
      await this.sleep(2000);

      // Step 3: Configure system
      this.log('Configure retry settings');
      await this.runCommand('config set max-retries 3', 'Set maximum retry attempts to 3');
      await this.runCommand('config set backoff-base 2', 'Set exponential backoff base to 2');
      await this.runCommand('config get', 'Show current configuration');
      await this.sleep(2000);

      // Step 4: Enqueue successful jobs
      this.log('Enqueue some successful jobs');
      await this.runCommand('enqueue \'{"id":"demo-1","command":"echo Hello from job 1"}\'', 'Simple echo command');
      await this.runCommand('enqueue \'{"id":"demo-2","command":"echo Hello from job 2"}\'', 'Another echo command');
      await this.runCommand('enqueue \'{"id":"demo-3","command":"sleep 3 && echo Job 3 completed"}\'', 'Job with delay');
      await this.sleep(1000);

      // Step 5: Enqueue a failing job
      this.log('Enqueue a job that will fail and retry');
      await this.runCommand('enqueue \'{"id":"fail-demo","command":"exit 1","max_retries":2}\'', 'Job that will fail and move to DLQ');
      await this.sleep(1000);

      // Step 6: List pending jobs
      this.log('List all pending jobs');
      await this.runCommand('list --state pending', 'Show jobs waiting to be processed');
      await this.sleep(2000);

      // Step 7: Start workers
      this.log('Start workers to process jobs');
      const worker = await this.startWorkerInBackground();
      console.log(chalk.green('✓ Worker started in background'));
      await this.sleep(3000);

      // Step 8: Monitor progress
      this.log('Monitor job processing progress');
      await this.runCommand('status', 'Check system status during processing');
      await this.sleep(2000);

      await this.runCommand('list --state processing', 'Show jobs currently being processed');
      await this.sleep(3000);

      // Step 9: Check completed jobs
      this.log('Check completed jobs');
      await this.runCommand('list --state completed', 'Show successfully completed jobs');
      await this.sleep(2000);

      // Step 10: Wait for failed job to move to DLQ
      this.log('Wait for failed job to exhaust retries and move to DLQ');
      console.log(chalk.gray('Waiting for exponential backoff retries (2^1 + 2^2 = 6 seconds)...'));
      await this.sleep(8000);

      // Step 11: Check DLQ
      this.log('Check Dead Letter Queue');
      await this.runCommand('dlq list', 'Show jobs that permanently failed');
      await this.sleep(2000);

      // Step 12: Retry job from DLQ
      this.log('Retry a job from Dead Letter Queue');
      await this.runCommand('dlq retry fail-demo', 'Move job back to pending queue');
      await this.sleep(2000);

      // Step 13: Final status
      this.log('Show final system status');
      await this.runCommand('status', 'Final overview of all job states');
      await this.runCommand('list', 'List all jobs in the system');

      // Step 14: Stop workers
      this.log('Stop workers gracefully');
      worker.kill('SIGTERM');
      console.log(chalk.green('✓ Worker stopped'));

      console.log(chalk.bold.green('\n🎉 Demo completed successfully!'));
      console.log(chalk.bold.green('====================================='));
      console.log('\nKey features demonstrated:');
      console.log('✅ Job enqueuing and management');
      console.log('✅ Worker processes');
      console.log('✅ Retry mechanism with exponential backoff');
      console.log('✅ Dead Letter Queue');
      console.log('✅ Configuration management');
      console.log('✅ Persistent job storage');
      console.log('✅ CLI interface');

    } catch (error) {
      console.error(chalk.red('\n❌ Demo failed:'), error.message);
      process.exit(1);
    }
  }
}

// Run demo if called directly
if (require.main === module) {
  const demo = new QueueCTLDemo();
  demo.runDemo().catch(error => {
    console.error('Demo error:', error);
    process.exit(1);
  });
}

module.exports = QueueCTLDemo;