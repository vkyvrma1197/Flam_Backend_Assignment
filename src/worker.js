const { spawn } = require('child_process');
const chalk = require('chalk');

class Worker {
  constructor(db, jobManager, configManager) {
    this.db = db;
    this.jobManager = jobManager;
    this.configManager = configManager;
    this.isRunning = false;
    this.currentJob = null;
    this.workerId = Math.random().toString(36).substr(2, 9);
  }

  async start() {
    this.isRunning = true;
    console.log(chalk.blue(`Worker ${this.workerId} started`));
    
    // Start the work loop
    this.workLoop();
  }

  async stop() {
    console.log(chalk.yellow(`Stopping worker ${this.workerId}...`));
    this.isRunning = false;
    
    // Wait for current job to complete if any
    while (this.currentJob) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log(chalk.green(`Worker ${this.workerId} stopped`));
  }

  async workLoop() {
    while (this.isRunning) {
      try {
        const job = await this.jobManager.getNextJob();
        
        if (job) {
          // Try to lock the job
          const locked = await this.jobManager.lockJob(job.id);
          
          if (locked) {
            this.currentJob = job;
            await this.processJob(job);
            this.currentJob = null;
          }
        } else {
          // No jobs available, wait a bit
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      } catch (error) {
        console.error(chalk.red(`Worker ${this.workerId} error:`, error.message));
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }

  async processJob(job) {
    console.log(chalk.blue(`Worker ${this.workerId} processing job ${job.id}: ${job.command}`));
    
    try {
      const result = await this.executeCommand(job.command);
      
      // Job completed successfully
      await this.jobManager.updateJobState(job.id, 'completed', {
        output: result.output,
        error: null
      });
      
      console.log(chalk.green(`Worker ${this.workerId} completed job ${job.id}`));
      
    } catch (error) {
      console.log(chalk.red(`Worker ${this.workerId} job ${job.id} failed: ${error.message}`));
      
      // Increment attempts and handle retry logic
      const updatedJob = await this.jobManager.incrementAttempts(job.id, this.configManager);
      
      await this.jobManager.updateJobState(job.id, updatedJob.state, {
        error: error.message,
        next_retry_at: updatedJob.next_retry_at
      });
      
      if (updatedJob.state === 'dead') {
        console.log(chalk.magenta(`Job ${job.id} moved to Dead Letter Queue after ${updatedJob.attempts} attempts`));
      } else {
        const nextRetry = new Date(updatedJob.next_retry_at);
        console.log(chalk.yellow(`Job ${job.id} will retry at ${nextRetry.toLocaleString()}`));
      }
    }
  }

  async executeCommand(command) {
    return new Promise((resolve, reject) => {
      // Parse command and arguments
      const parts = command.trim().split(/\s+/);
      const cmd = parts[0];
      const args = parts.slice(1);
      
      let output = '';
      let errorOutput = '';
      
      const child = spawn(cmd, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: true
      });
      
      child.stdout.on('data', (data) => {
        output += data.toString();
      });
      
      child.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });
      
      child.on('close', (code) => {
        if (code === 0) {
          resolve({
            output: output.trim(),
            exitCode: code
          });
        } else {
          reject(new Error(`Command failed with exit code ${code}: ${errorOutput.trim() || output.trim()}`));
        }
      });
      
      child.on('error', (error) => {
        reject(new Error(`Failed to execute command: ${error.message}`));
      });
      
      // Set a timeout for long-running commands (configurable)
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Command timed out'));
      }, 300000); // 5 minutes default timeout
      
      child.on('close', () => {
        clearTimeout(timeout);
      });
    });
  }
}

module.exports = Worker;