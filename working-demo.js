#!/usr/bin/env node

/**
 * QueueCTL Working Demo
 * This demonstrates all QueueCTL features using the programmatic API
 */

const QueueCTL = require('./src/queuectl');
const { spawn } = require('child_process');

class WorkingDemo {
  constructor() {
    this.queuectl = new QueueCTL();
  }

  async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async log(message, type = 'info') {
    const colors = {
      info: '\x1b[36m',    // Cyan
      success: '\x1b[32m', // Green
      warning: '\x1b[33m', // Yellow
      error: '\x1b[31m',   // Red
      reset: '\x1b[0m'     // Reset
    };
    
    console.log(`${colors[type]}${message}${colors.reset}`);
  }

  async startWorkerInBackground() {
    console.log('\n🔧 Starting worker in background...');
    
    const worker = spawn('node', ['bin/queuectl.js', 'worker', 'start'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true
    });

    // Give worker time to start
    await this.sleep(2000);
    
    return worker;
  }

  async runDemo() {
    await this.log('\n🎬 QueueCTL Working Demo', 'success');
    await this.log('========================\n', 'success');
    
    try {
      // Step 1: Initialize system
      await this.log('Step 1: Initializing QueueCTL system...', 'info');
      await this.queuectl.initialize();
      await this.log('✅ System initialized', 'success');

      // Step 2: Check initial status
      await this.log('\nStep 2: Checking initial system status...', 'info');
      let status = await this.queuectl.getStatus();
      console.log('Status:', status);
      await this.log('✅ Initial status retrieved', 'success');

      // Step 3: Configure system
      await this.log('\nStep 3: Configuring system settings...', 'info');
      await this.queuectl.setConfig('max-retries', '3');
      await this.queuectl.setConfig('backoff-base', '2');
      const config = await this.queuectl.getConfig();
      console.log('Configuration:', config);
      await this.log('✅ System configured', 'success');

      // Step 4: Enqueue successful jobs
      await this.log('\nStep 4: Enqueuing successful jobs...', 'info');
      
      const job1 = await this.queuectl.enqueue({
        id: 'demo-job-1',
        command: 'echo Hello from Job 1',
        max_retries: 3
      });
      console.log('Job 1 enqueued:', job1.id);

      const job2 = await this.queuectl.enqueue({
        id: 'demo-job-2',
        command: 'echo Hello from Job 2',
        max_retries: 3
      });
      console.log('Job 2 enqueued:', job2.id);

      const job3 = await this.queuectl.enqueue({
        id: 'demo-job-3',
        command: 'ping -n 2 127.0.0.1 > nul && echo Job 3 completed after delay',
        max_retries: 3
      });
      console.log('Job 3 enqueued:', job3.id);

      await this.log('✅ 3 successful jobs enqueued', 'success');

      // Step 5: Enqueue a failing job
      await this.log('\nStep 5: Enqueuing a job that will fail...', 'info');
      const failJob = await this.queuectl.enqueue({
        id: 'fail-job',
        command: 'exit 1',
        max_retries: 2
      });
      console.log('Failing job enqueued:', failJob.id);
      await this.log('✅ Failing job enqueued', 'success');

      // Step 6: List pending jobs
      await this.log('\nStep 6: Listing pending jobs...', 'info');
      const pendingJobs = await this.queuectl.listJobs('pending');
      console.log(`Found ${pendingJobs.length} pending jobs:`);
      pendingJobs.forEach(job => {
        console.log(`  - ${job.id}: ${job.command}`);
      });
      await this.log('✅ Pending jobs listed', 'success');

      // Step 7: Start worker
      await this.log('\nStep 7: Starting worker to process jobs...', 'info');
      const worker = await this.startWorkerInBackground();
      await this.log('✅ Worker started', 'success');

      // Step 8: Monitor progress
      await this.log('\nStep 8: Monitoring job processing...', 'info');
      
      for (let i = 0; i < 6; i++) {
        await this.sleep(3000);
        status = await this.queuectl.getStatus();
        console.log(`Progress check ${i + 1}:`, status);
        
        if (status.pending === 0 && status.processing === 0) {
          break;
        }
      }

      // Step 9: Check completed jobs
      await this.log('\nStep 9: Checking completed jobs...', 'info');
      const completedJobs = await this.queuectl.listJobs('completed');
      console.log(`Completed jobs: ${completedJobs.length}`);
      completedJobs.forEach(job => {
        console.log(`  ✅ ${job.id}: ${job.command}`);
      });

      // Step 10: Wait for failed job to move to DLQ
      await this.log('\nStep 10: Waiting for failed job to move to DLQ...', 'info');
      await this.log('Waiting for exponential backoff retries...', 'warning');
      
      // Wait for retries: 2^1 + 2^2 = 6 seconds + processing time
      await this.sleep(10000);

      // Step 11: Check DLQ
      await this.log('\nStep 11: Checking Dead Letter Queue...', 'info');
      const dlqJobs = await this.queuectl.listDLQ();
      console.log(`DLQ jobs: ${dlqJobs.length}`);
      dlqJobs.forEach(job => {
        console.log(`  💀 ${job.id}: ${job.command} (attempts: ${job.attempts})`);
      });

      if (dlqJobs.length > 0) {
        // Step 12: Retry job from DLQ
        await this.log('\nStep 12: Retrying job from DLQ...', 'info');
        const retriedJob = await this.queuectl.retryFromDLQ(dlqJobs[0].id);
        console.log('Job retried:', retriedJob.id, 'new state:', retriedJob.state);
        await this.log('✅ Job moved back to pending queue', 'success');
      }

      // Step 13: Final status
      await this.log('\nStep 13: Final system status...', 'info');
      const finalStatus = await this.queuectl.getStatus();
      console.log('Final status:', finalStatus);

      const allJobs = await this.queuectl.listJobs();
      console.log(`\nTotal jobs in system: ${allJobs.length}`);
      allJobs.forEach(job => {
        const stateEmoji = {
          pending: '⏳',
          processing: '🔄',
          completed: '✅',
          failed: '❌',
          dead: '💀'
        };
        console.log(`  ${stateEmoji[job.state]} ${job.id}: ${job.state} (attempts: ${job.attempts}/${job.max_retries})`);
      });

      // Step 14: Stop worker
      await this.log('\nStep 14: Stopping worker...', 'info');
      worker.kill('SIGTERM');
      await this.sleep(2000);
      await this.log('✅ Worker stopped', 'success');

      // Demo summary
      await this.log('\n🎉 Demo completed successfully!', 'success');
      await this.log('=====================================', 'success');
      console.log('\nKey features demonstrated:');
      console.log('✅ Job enqueuing and management');
      console.log('✅ Worker processes');
      console.log('✅ Retry mechanism with exponential backoff');
      console.log('✅ Dead Letter Queue');
      console.log('✅ Configuration management');
      console.log('✅ Persistent job storage');
      console.log('✅ Real-time job monitoring');

      await this.log('\n📊 Performance Summary:', 'info');
      console.log(`- Jobs processed: ${finalStatus.completed + finalStatus.dead}`);
      console.log(`- Success rate: ${Math.round((finalStatus.completed / (finalStatus.completed + finalStatus.dead)) * 100)}%`);
      console.log(`- Jobs in DLQ: ${finalStatus.dead}`);

    } catch (error) {
      await this.log(`\n❌ Demo failed: ${error.message}`, 'error');
      console.error(error);
    } finally {
      await this.queuectl.shutdown();
    }
  }
}

// Run demo if called directly
if (require.main === module) {
  const demo = new WorkingDemo();
  demo.runDemo().catch(error => {
    console.error('Demo error:', error);
    process.exit(1);
  });
}

module.exports = WorkingDemo;