const QueueCTL = require('../src/queuectl');
const fs = require('fs');
const path = require('path');

describe('QueueCTL Integration Tests', () => {
  let queuectl;
  const testDbPath = path.join(__dirname, 'test.db');

  beforeEach(async () => {
    // Clean up test database
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    
    queuectl = new QueueCTL();
    // Override database path for testing
    queuectl.db.dbPath = testDbPath;
  });

  afterEach(async () => {
    await queuectl.shutdown();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  test('should enqueue a job successfully', async () => {
    const jobData = {
      id: 'test-job-1',
      command: 'echo "Hello World"',
      max_retries: 3
    };

    const job = await queuectl.enqueue(jobData);
    
    expect(job.id).toBe('test-job-1');
    expect(job.command).toBe('echo "Hello World"');
    expect(job.state).toBe('pending');
    expect(job.attempts).toBe(0);
    expect(job.max_retries).toBe(3);
  });

  test('should list jobs correctly', async () => {
    await queuectl.enqueue({ id: 'job1', command: 'echo test1' });
    await queuectl.enqueue({ id: 'job2', command: 'echo test2' });

    const jobs = await queuectl.listJobs();
    expect(jobs).toHaveLength(2);
    expect(jobs[0].id).toBe('job2'); // Most recent first
    expect(jobs[1].id).toBe('job1');
  });

  test('should get status correctly', async () => {
    await queuectl.enqueue({ id: 'job1', command: 'echo test' });
    await queuectl.enqueue({ id: 'job2', command: 'echo test' });

    const status = await queuectl.getStatus();
    expect(status.pending).toBe(2);
    expect(status.processing).toBe(0);
    expect(status.completed).toBe(0);
    expect(status.failed).toBe(0);
    expect(status.dead).toBe(0);
  });

  test('should handle configuration', async () => {
    await queuectl.setConfig('max-retries', '5');
    const config = await queuectl.getConfig('max-retries');
    expect(config['max-retries']).toBe('5');
  });

  test('should validate configuration values', async () => {
    await expect(queuectl.setConfig('max-retries', 'invalid')).rejects.toThrow();
    await expect(queuectl.setConfig('invalid-key', '5')).rejects.toThrow();
  });

  test('should handle DLQ operations', async () => {
    // This would require more complex setup with actual job execution
    // For now, we'll test the basic DLQ listing
    const dlqJobs = await queuectl.listDLQ();
    expect(Array.isArray(dlqJobs)).toBe(true);
  });
});

// Manual test script for CLI validation
if (require.main === module) {
  console.log('Running manual integration tests...');
  
  async function runManualTests() {
    const queuectl = new QueueCTL();
    
    try {
      console.log('1. Testing job enqueue...');
      const job = await queuectl.enqueue({
        id: 'manual-test-1',
        command: 'echo "Manual test successful"'
      });
      console.log('✓ Job enqueued:', job.id);

      console.log('2. Testing status...');
      const status = await queuectl.getStatus();
      console.log('✓ Status:', status);

      console.log('3. Testing job listing...');
      const jobs = await queuectl.listJobs();
      console.log('✓ Jobs found:', jobs.length);

      console.log('4. Testing configuration...');
      await queuectl.setConfig('max-retries', '4');
      const config = await queuectl.getConfig('max-retries');
      console.log('✓ Config set:', config);

      console.log('\n✅ All manual tests passed!');
      
    } catch (error) {
      console.error('❌ Manual test failed:', error.message);
    } finally {
      await queuectl.shutdown();
    }
  }

  runManualTests();
}