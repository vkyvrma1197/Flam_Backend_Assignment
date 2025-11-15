#!/usr/bin/env node

const { program } = require('commander');
const QueueCTL = require('../src/queuectl');
const chalk = require('chalk');

const queuectl = new QueueCTL();

program
  .name('queuectl')
  .description('CLI-based background job queue system')
  .version('1.0.0');

// Enqueue command
program
  .command('enqueue <job>')
  .description('Add a new job to the queue')
  .action(async (jobData) => {
    try {
      const job = JSON.parse(jobData);
      const result = await queuectl.enqueue(job);
      console.log(chalk.green('✓ Job enqueued successfully:'));
      console.log(JSON.stringify(result, null, 2));
    } catch (error) {
      console.error(chalk.red('✗ Error enqueuing job:'), error.message);
      process.exit(1);
    }
  });

// Worker commands
const worker = program.command('worker').description('Worker management commands');

worker
  .command('start')
  .option('--count <number>', 'Number of workers to start', '1')
  .description('Start one or more workers')
  .action(async (options) => {
    try {
      const count = parseInt(options.count);
      console.log(chalk.blue(`Starting ${count} worker(s)...`));
      await queuectl.startWorkers(count);
    } catch (error) {
      console.error(chalk.red('✗ Error starting workers:'), error.message);
      process.exit(1);
    }
  });

worker
  .command('stop')
  .description('Stop running workers gracefully')
  .action(async () => {
    try {
      console.log(chalk.yellow('Stopping workers gracefully...'));
      await queuectl.stopWorkers();
      console.log(chalk.green('✓ All workers stopped'));
    } catch (error) {
      console.error(chalk.red('✗ Error stopping workers:'), error.message);
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show summary of all job states & active workers')
  .action(async () => {
    try {
      const status = await queuectl.getStatus();
      queuectl.displayStatus(status);
    } catch (error) {
      console.error(chalk.red('✗ Error getting status:'), error.message);
      process.exit(1);
    }
  });

// List command
program
  .command('list')
  .option('--state <state>', 'Filter jobs by state (pending, processing, completed, failed, dead)')
  .description('List jobs by state')
  .action(async (options) => {
    try {
      const jobs = await queuectl.listJobs(options.state);
      queuectl.displayJobs(jobs, options.state);
    } catch (error) {
      console.error(chalk.red('✗ Error listing jobs:'), error.message);
      process.exit(1);
    }
  });

// DLQ commands
const dlq = program.command('dlq').description('Dead Letter Queue management');

dlq
  .command('list')
  .description('View jobs in Dead Letter Queue')
  .action(async () => {
    try {
      const jobs = await queuectl.listDLQ();
      queuectl.displayJobs(jobs, 'dead');
    } catch (error) {
      console.error(chalk.red('✗ Error listing DLQ:'), error.message);
      process.exit(1);
    }
  });

dlq
  .command('retry <jobId>')
  .description('Retry a job from Dead Letter Queue')
  .action(async (jobId) => {
    try {
      const result = await queuectl.retryFromDLQ(jobId);
      console.log(chalk.green('✓ Job moved back to queue:'));
      console.log(JSON.stringify(result, null, 2));
    } catch (error) {
      console.error(chalk.red('✗ Error retrying job:'), error.message);
      process.exit(1);
    }
  });

// Config commands
const config = program.command('config').description('Configuration management');

config
  .command('set <key> <value>')
  .description('Set configuration value')
  .action(async (key, value) => {
    try {
      await queuectl.setConfig(key, value);
      console.log(chalk.green(`✓ Configuration updated: ${key} = ${value}`));
    } catch (error) {
      console.error(chalk.red('✗ Error setting config:'), error.message);
      process.exit(1);
    }
  });

config
  .command('get [key]')
  .description('Get configuration value(s)')
  .action(async (key) => {
    try {
      const config = await queuectl.getConfig(key);
      if (key) {
        console.log(`${key}: ${config[key]}`);
      } else {
        console.log('Current configuration:');
        console.log(JSON.stringify(config, null, 2));
      }
    } catch (error) {
      console.error(chalk.red('✗ Error getting config:'), error.message);
      process.exit(1);
    }
  });

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log(chalk.yellow('\nReceived SIGINT, shutting down gracefully...'));
  await queuectl.shutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log(chalk.yellow('\nReceived SIGTERM, shutting down gracefully...'));
  await queuectl.shutdown();
  process.exit(0);
});

program.parse();