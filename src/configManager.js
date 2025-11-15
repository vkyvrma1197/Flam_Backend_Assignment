class ConfigManager {
  constructor(db) {
    this.db = db;
    this.defaultConfig = {
      'max-retries': '3',
      'backoff-base': '2',
      'worker-timeout': '300',
      'poll-interval': '1000'
    };
  }

  async initialize() {
    // Set default configuration if not exists
    for (const [key, value] of Object.entries(this.defaultConfig)) {
      const existing = await this.db.get('SELECT * FROM config WHERE key = ?', [key]);
      if (!existing) {
        await this.db.run('INSERT INTO config (key, value) VALUES (?, ?)', [key, value]);
      }
    }
  }

  async set(key, value) {
    // Validate configuration keys
    const validKeys = Object.keys(this.defaultConfig);
    if (!validKeys.includes(key)) {
      throw new Error(`Invalid configuration key: ${key}. Valid keys: ${validKeys.join(', ')}`);
    }

    // Validate values
    await this.validateConfigValue(key, value);

    // Update or insert configuration
    const existing = await this.db.get('SELECT * FROM config WHERE key = ?', [key]);
    
    if (existing) {
      await this.db.run('UPDATE config SET value = ? WHERE key = ?', [value, key]);
    } else {
      await this.db.run('INSERT INTO config (key, value) VALUES (?, ?)', [key, value]);
    }

    return { key, value };
  }

  async get(key) {
    if (key) {
      const result = await this.db.get('SELECT value FROM config WHERE key = ?', [key]);
      return { [key]: result ? result.value : undefined };
    } else {
      const results = await this.db.all('SELECT key, value FROM config');
      const config = {};
      results.forEach(row => {
        config[row.key] = row.value;
      });
      return config;
    }
  }

  async validateConfigValue(key, value) {
    switch (key) {
      case 'max-retries':
      case 'backoff-base':
      case 'worker-timeout':
      case 'poll-interval':
        const numValue = parseInt(value);
        if (isNaN(numValue) || numValue < 0) {
          throw new Error(`${key} must be a non-negative integer`);
        }
        if (key === 'max-retries' && numValue > 10) {
          throw new Error('max-retries cannot exceed 10');
        }
        if (key === 'backoff-base' && (numValue < 1 || numValue > 10)) {
          throw new Error('backoff-base must be between 1 and 10');
        }
        break;
      default:
        throw new Error(`Unknown configuration key: ${key}`);
    }
  }

  async getMaxRetries() {
    const config = await this.get('max-retries');
    return parseInt(config['max-retries']) || 3;
  }

  async getBackoffBase() {
    const config = await this.get('backoff-base');
    return parseInt(config['backoff-base']) || 2;
  }

  async getWorkerTimeout() {
    const config = await this.get('worker-timeout');
    return parseInt(config['worker-timeout']) || 300;
  }

  async getPollInterval() {
    const config = await this.get('poll-interval');
    return parseInt(config['poll-interval']) || 1000;
  }
}

module.exports = ConfigManager;