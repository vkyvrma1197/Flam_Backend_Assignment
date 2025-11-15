#!/usr/bin/env node

const QueueCTL = require('./src/queuectl');

async function runQuickTest() {
  const queuectl = new QueueCTL();
  
  try {
    console.log('🚀 QueueCTL Quick Test\n');
    
    // Test 1: Enqueue a job
    console.log('1. Enqueuing a test job...');
    const job = await queuectl.enqueue({
      id: 'quick-test-1',
      command: 'echo Hello QueueCTL World',
      max_retries: 3
    });
    console.log('✅ Job enqueued:', job.id);
    
    // Test 2: Check status
    console.log('\n2. Checking system status...');
    const status = await queuectl.getStatus();
    console.log('✅ Status:', status);
    
    // Test 3: List jobs
    console.log('\n3. Listing all jobs...');
    const jobs = await queuectl.listJobs();
    console.log('✅ Jobs found:', jobs.length);
    jobs.forEach(job => {
      console.log(`   - ${job.id}: ${job.command} (${job.state})`);
    });
    
    // Test 4: Configuration
    console.log('\n4. Testing configuration...');
    await queuectl.setConfig('max-retries', '5');
    const config = await queuectl.getConfig('max-retries');
    console.log('✅ Config set:', config);
    
    // Test 5: Enqueue a failing job
    console.log('\n5. Enqueuing a job that will fail...');
    const failJob = await queuectl.enqueue({
      id: 'fail-test',
      command: 'exit 1',
      max_retries: 2
    });
    console.log('✅ Failing job enqueued:', failJob.id);
    
    // Test 6: Final status
    console.log('\n6. Final status check...');
    const finalStatus = await queuectl.getStatus();
    console.log('✅ Final status:', finalStatus);
    
    console.log('\n🎉 All tests completed successfully!');
    console.log('\nTo see workers in action, run:');
    console.log('  node bin/queuectl.js worker start');
    console.log('\nTo monitor progress:');
    console.log('  node bin/queuectl.js status');
    console.log('  node bin/queuectl.js list');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  } finally {
    await queuectl.shutdown();
  }
}

runQuickTest();