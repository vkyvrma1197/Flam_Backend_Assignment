const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

class Database {
  constructor() {
    this.dbPath = path.join(process.cwd(), 'queuectl.db');
    this.db = null;
  }

  async initialize() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          reject(err);
          return;
        }
        this.createTables().then(resolve).catch(reject);
      });
    });
  }

  async createTables() {
    const createJobsTable = `
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        command TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'pending',
        attempts INTEGER DEFAULT 0,
        max_retries INTEGER DEFAULT 3,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        next_retry_at TEXT,
        output TEXT,
        error TEXT
      )
    `;

    const createConfigTable = `
      CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `;

    const createIndexes = [
      'CREATE INDEX IF NOT EXISTS idx_jobs_state ON jobs(state)',
      'CREATE INDEX IF NOT EXISTS idx_jobs_next_retry ON jobs(next_retry_at)',
      'CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created_at)'
    ];

    return new Promise((resolve, reject) => {
      this.db.serialize(() => {
        this.db.run(createJobsTable, (err) => {
          if (err) {
            reject(err);
            return;
          }
          
          this.db.run(createConfigTable, (err) => {
            if (err) {
              reject(err);
              return;
            }
            
            // Create indexes
            let indexCount = 0;
            createIndexes.forEach(index => {
              this.db.run(index, (err) => {
                if (err) {
                  reject(err);
                  return;
                }
                indexCount++;
                if (indexCount === createIndexes.length) {
                  resolve();
                }
              });
            });
          });
        });
      });
    });
  }

  async run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) {
          reject(err);
          return;
        }
        resolve({ id: this.lastID, changes: this.changes });
      });
    });
  }

  async get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(row);
      });
    });
  }

  async all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(rows);
      });
    });
  }

  async close() {
    return new Promise((resolve, reject) => {
      if (this.db) {
        this.db.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      } else {
        resolve();
      }
    });
  }
}

module.exports = Database;