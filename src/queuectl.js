const Database = require('./database');
const Worker = require('./worker');
const JobManager = require('./jobManager');
const ConfigManager = require('./configManager');
const chalk = require('chalk');
const Table = require('cli-table3');

class QueueCTL {
  constructor() {
    this.db = new Database();
    this.jobManager = new JobManager(this.db);
    this.configManager = new ConfigManager(this.db);
    this.workers = [];
    this.isShuttingDown = false;
  }

  async initialize() {
    if (!this.initialized) {
      await this.db.initialize();
      await this.configManager.initialize();
      this.initialized = true;
    }
  }

  async enqueue(jobData) {
    await this.initialize();
    return await this.jobManager.enqueue(jobData);
  }

  async startWorkers(count = 1) {
    await this.initialize();
    
    console.log(chalk.blue(`Starting ${count} worker(s)...`));
    
    for (let i = 0; i < count; i++) {
      const worker = new Worker(this.db, this.jobManager, this.configManager);
      this.workers.push(worker);
      await worker.start();
      console.log(chalk.green(`✓ Worker ${i + 1} started`));
    }

    console.log(chalk.green(`✓ All ${count} worker(s) started successfully`));
    
    // Keep the process alive
    process.stdin.resume();
    
    // Handle graceful shutdown
    const gracefulShutdown = async () => {
      if (this.isShuttingDown) return;
      this.isShuttingDown = true;
      
      console.log(chalk.yellow('\nShutting down workers gracefully...'));
      await this.stopWorkers();
      process.exit(0);
    };

    process.on('SIGINT', gracefulShutdown);
    process.on('SIGTERM', gracefulShutdown);
  }

  async stopWorkers() {
    console.log(chalk.yellow('Stopping all workers...'));
    
    const stopPromises = this.workers.map(worker => worker.stop());
    await Promise.all(stopPromises);
    
    this.workers = [];
    console.log(chalk.green('✓ All workers stopped'));
  }

  async getStatus() {
    await this.initialize();
    return await this.jobManager.getStatus();
  }

  displayStatus(status) {
    console.log(chalk.bold('\n📊 QueueCTL Status\n'));
    
    const table = new Table({
      head: ['Metric', 'Count'],
      colWidths: [20, 10]
    });

    table.push(
      ['Pending Jobs', status.pending],
      ['Processing Jobs', status.processing],
      ['Completed Jobs', status.completed],
      ['Failed Jobs', status.failed],
      ['Dead Jobs (DLQ)', status.dead],
      ['Active Workers', this.workers.length]
    );

    console.log(table.toString());
    console.log(chalk.gray(`\nLast updated: ${new Date().toISOString()}`));
  }

  async listJobs(state) {
    await this.initialize();
    return await this.jobManager.listJobs(state);
  }

  displayJobs(jobs, state) {
    const stateText = state ? ` (${state.toUpperCase()})` : '';
    console.log(chalk.bold(`\n📋 Jobs${stateText}\n`));

    if (jobs.length === 0) {
      console.log(chalk.gray('No jobs found.'));
      return;
    }

    const table = new Table({
      head: ['ID', 'Command', 'State', 'Attempts', 'Created', 'Updated'],
      colWidths: [15, 30, 12, 10, 20, 20]
    });

    jobs.forEach(job => {
      const stateColor = this.getStateColor(job.state);
      table.push([
        job.id.substring(0, 12) + '...',
        job.command.length > 25 ? job.command.substring(0, 25) + '...' : job.command,
        stateColor(job.state),
        `${job.attempts}/${job.max_retries}`,
        new Date(job.created_at).toLocaleString(),
        new Date(job.updated_at).toLocaleString()
      ]);
    });

    console.log(table.toString());
    console.log(chalk.gray(`\nTotal: ${jobs.length} jobs`));
  }

  getStateColor(state) {
    const colors = {
      pending: chalk.yellow,
      processing: chalk.blue,
      completed: chalk.green,
      failed: chalk.red,
      dead: chalk.magenta
    };
    return colors[state] || chalk.white;
  }

  async listDLQ() {
    await this.initialize();
    return await this.jobManager.listDLQ();
  }

  async retryFromDLQ(jobId) {
    await this.initialize();
    return await this.jobManager.retryFromDLQ(jobId);
  }

  async setConfig(key, value) {
    await this.initialize();
    return await this.configManager.set(key, value);
  }

  async getConfig(key) {
    await this.initialize();
    return await this.configManager.get(key);
  }

  async shutdown() {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;
    
    await this.stopWorkers();
    if (this.db) {
      await this.db.close();
    }
  }
}

module.exports = QueueCTL;