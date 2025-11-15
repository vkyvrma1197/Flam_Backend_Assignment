const { v4: uuidv4 } = require('uuid');

class JobManager {
  constructor(db) {
    this.db = db;
  }

  async enqueue(jobData) {
    const job = {
      id: jobData.id || uuidv4(),
      command: jobData.command,
      state: 'pending',
      attempts: 0,
      max_retries: jobData.max_retries || 3,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      next_retry_at: null,
      output: null,
      error: null
    };

    // Validate required fields
    if (!job.command) {
      throw new Error('Job command is required');
    }

    const sql = `
      INSERT INTO jobs (id, command, state, attempts, max_retries, created_at, updated_at, next_retry_at, output, error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await this.db.run(sql, [
      job.id, job.command, job.state, job.attempts, job.max_retries,
      job.created_at, job.updated_at, job.next_retry_at, job.output, job.error
    ]);

    return job;
  }

  async getNextJob() {
    const now = new Date().toISOString();
    
    // Get pending jobs or failed jobs ready for retry
    const sql = `
      SELECT * FROM jobs 
      WHERE (state = 'pending' OR (state = 'failed' AND next_retry_at <= ?))
      ORDER BY created_at ASC 
      LIMIT 1
    `;

    return await this.db.get(sql, [now]);
  }

  async updateJobState(jobId, state, data = {}) {
    const updates = {
      state,
      updated_at: new Date().toISOString(),
      ...data
    };

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    values.push(jobId);

    const sql = `UPDATE jobs SET ${setClause} WHERE id = ?`;
    await this.db.run(sql, values);

    return await this.getJob(jobId);
  }

  async getJob(jobId) {
    const sql = 'SELECT * FROM jobs WHERE id = ?';
    return await this.db.get(sql, [jobId]);
  }

  async incrementAttempts(jobId, configManager) {
    const job = await this.getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    const newAttempts = job.attempts + 1;
    const updates = {
      attempts: newAttempts,
      updated_at: new Date().toISOString()
    };

    // If max retries exceeded, move to dead state
    if (newAttempts >= job.max_retries) {
      updates.state = 'dead';
      updates.next_retry_at = null;
    } else {
      // Calculate next retry time with exponential backoff: delay = base ^ attempts seconds
      const backoffBase = configManager ? await configManager.getBackoffBase() : 2;
      const delaySeconds = Math.pow(backoffBase, newAttempts);
      updates.next_retry_at = new Date(Date.now() + (delaySeconds * 1000)).toISOString();
      updates.state = 'failed';
    }

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    values.push(jobId);

    const sql = `UPDATE jobs SET ${setClause} WHERE id = ?`;
    await this.db.run(sql, values);

    return await this.getJob(jobId);
  }

  async getStatus() {
    const sql = `
      SELECT state, COUNT(*) as count 
      FROM jobs 
      GROUP BY state
    `;

    const results = await this.db.all(sql);
    const status = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      dead: 0
    };

    results.forEach(row => {
      status[row.state] = row.count;
    });

    return status;
  }

  async listJobs(state) {
    let sql = 'SELECT * FROM jobs';
    let params = [];

    if (state) {
      sql += ' WHERE state = ?';
      params.push(state);
    }

    sql += ' ORDER BY created_at DESC';

    return await this.db.all(sql, params);
  }

  async listDLQ() {
    const sql = 'SELECT * FROM jobs WHERE state = ? ORDER BY updated_at DESC';
    return await this.db.all(sql, ['dead']);
  }

  async retryFromDLQ(jobId) {
    const job = await this.getJob(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    if (job.state !== 'dead') {
      throw new Error(`Job ${jobId} is not in dead state`);
    }

    // Reset job for retry
    const updates = {
      state: 'pending',
      attempts: 0,
      next_retry_at: null,
      updated_at: new Date().toISOString(),
      error: null
    };

    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    values.push(jobId);

    const sql = `UPDATE jobs SET ${setClause} WHERE id = ?`;
    await this.db.run(sql, values);

    return await this.getJob(jobId);
  }

  async lockJob(jobId) {
    // Simple locking mechanism - update to processing state
    const result = await this.db.run(
      'UPDATE jobs SET state = ?, updated_at = ? WHERE id = ? AND state IN (?, ?)',
      ['processing', new Date().toISOString(), jobId, 'pending', 'failed']
    );

    return result.changes > 0;
  }
}

module.exports = JobManager;