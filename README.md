# QueueCTL - CLI-based Background Job Queue System

A production-grade job queue system that manages background jobs with worker processes, handles retries using exponential backoff, and maintains a Dead Letter Queue (DLQ) for permanently failed jobs.

## 🚀 Features

- **Job Management**: Enqueue and manage background jobs with persistent storage
- **Multiple Workers**: Run multiple worker processes in parallel
- **Retry Logic**: Automatic retry with exponential backoff for failed jobs
- **Dead Letter Queue**: Handle permanently failed jobs
- **Persistent Storage**: SQLite database for job persistence across restarts
- **Configuration Management**: Configurable retry counts and backoff settings
- **CLI Interface**: Complete command-line interface for all operations
- **Graceful Shutdown**: Workers finish current jobs before stopping

## 📦 Installation

```bash
# Clone the repository
git clone <repository-url>
cd queuectl

# Install dependencies
npm install

# Make CLI globally available
npm link
```

## 🔧 Setup Instructions

1. **Install Node.js** (version 14 or higher)
2. **Install dependencies**: `npm install`
3. **Make CLI available**: `npm link` (optional, for global access)
4. **Database**: SQLite database (`queuectl.db`) will be created automatically

## 💻 Usage Examples

### Enqueue Jobs

```bash
# Basic job
queuectl enqueue '{"id":"job1","command":"echo Hello World"}'

# Job with custom retry count
queuectl enqueue '{"id":"job2","command":"sleep 5","max_retries":5}'

# Job that will fail (for testing)
queuectl enqueue '{"id":"job3","command":"exit 1"}'
```

### Worker Management

```bash
# Start a single worker
queuectl worker start

# Start multiple workers
queuectl worker start --count 3

# Stop all workers gracefully
queuectl worker stop
```

### Monitor Jobs

```bash
# Show system status
queuectl status

# List all jobs
queuectl list

# List jobs by state
queuectl list --state pending
queuectl list --state completed
queuectl list --state failed
queuectl list --state dead
```

### Dead Letter Queue Management

```bash
# View jobs in DLQ
queuectl dlq list

# Retry a job from DLQ
queuectl dlq retry job1
```

### Configuration

```bash
# Set maximum retries
queuectl config set max-retries 5

# Set backoff base (exponential backoff multiplier)
queuectl config set backoff-base 3

# View current configuration
queuectl config get

# View specific config value
queuectl config get max-retries
```

## 🏗️ Architecture Overview

### Job Lifecycle

1. **Pending**: Job is queued and waiting for a worker
2. **Processing**: Job is being executed by a worker
3. **Completed**: Job executed successfully
4. **Failed**: Job failed but can be retried
5. **Dead**: Job permanently failed (moved to DLQ)

### Components

- **Database**: SQLite for persistent job storage
- **JobManager**: Handles job CRUD operations and state management
- **Worker**: Executes jobs and handles failures
- **ConfigManager**: Manages system configuration
- **QueueCTL**: Main orchestrator class

### Data Persistence

Jobs are stored in SQLite with the following schema:

```sql
CREATE TABLE jobs (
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
);
```

### Worker Logic

- Workers poll for available jobs every second
- Jobs are locked during processing to prevent duplicate execution
- Failed jobs are retried with exponential backoff: `delay = base^attempts seconds`
- Jobs exceeding max retries are moved to Dead Letter Queue

## 🧪 Testing Instructions

### Basic Functionality Test

```bash
# 1. Start workers in background
queuectl worker start --count 2 &

# 2. Enqueue test jobs
queuectl enqueue '{"id":"test1","command":"echo Success"}'
queuectl enqueue '{"id":"test2","command":"sleep 3"}'
queuectl enqueue '{"id":"test3","command":"exit 1","max_retries":2}'

# 3. Check status
queuectl status
queuectl list

# 4. Wait and check again
sleep 10
queuectl status
queuectl list --state completed
queuectl list --state dead

# 5. Test DLQ
queuectl dlq list
queuectl dlq retry test3

# 6. Stop workers
queuectl worker stop
```

### Persistence Test

```bash
# 1. Enqueue jobs
queuectl enqueue '{"id":"persist1","command":"echo Persistent"}'

# 2. Check jobs exist
queuectl list

# 3. Restart system (jobs should still be there)
queuectl list
```

### Configuration Test

```bash
# Test configuration management
queuectl config set max-retries 5
queuectl config get max-retries
queuectl enqueue '{"id":"config-test","command":"exit 1"}'
# Job should retry 5 times before going to DLQ
```

## ⚙️ Configuration Options

| Key | Description | Default | Range |
|-----|-------------|---------|-------|
| `max-retries` | Maximum retry attempts | 3 | 0-10 |
| `backoff-base` | Exponential backoff base | 2 | 1-10 |
| `worker-timeout` | Job timeout in seconds | 300 | 1+ |
| `poll-interval` | Worker polling interval (ms) | 1000 | 100+ |

## 🔍 Assumptions & Trade-offs

### Assumptions
- Commands are shell-executable strings
- SQLite is sufficient for the scale requirements
- Jobs don't require complex dependencies or setup
- Single-machine deployment (no distributed workers)

### Trade-offs
- **Simplicity vs Features**: Chose SQLite over complex message queues for simplicity
- **Performance vs Reliability**: Polling-based workers for simplicity over event-driven
- **Storage vs Memory**: Persistent storage for reliability over in-memory speed
- **Locking**: Simple state-based locking vs distributed locks

## 🚨 Error Handling

- **Invalid Commands**: Jobs with non-existent commands fail gracefully
- **Timeouts**: Long-running jobs are terminated after timeout
- **Database Errors**: Graceful handling with error messages
- **Worker Crashes**: Workers restart automatically on errors
- **Graceful Shutdown**: SIGINT/SIGTERM handled properly

## 📊 Example Output

### Status Command
```
📊 QueueCTL Status

┌──────────────────┬───────┐
│ Metric           │ Count │
├──────────────────┼───────┤
│ Pending Jobs     │ 2     │
│ Processing Jobs  │ 1     │
│ Completed Jobs   │ 15    │
│ Failed Jobs      │ 0     │
│ Dead Jobs (DLQ)  │ 3     │
│ Active Workers   │ 2     │
└──────────────────┴───────┘

Last updated: 2025-11-14T10:30:00.000Z
```

### Job List
```
📋 Jobs (COMPLETED)

┌─────────────────┬────────────────────────────────┬──────────────┬──────────┬──────────────────────┬──────────────────────┐
│ ID              │ Command                        │ State        │ Attempts │ Created              │ Updated              │
├─────────────────┼────────────────────────────────┼──────────────┼──────────┼──────────────────────┼──────────────────────┤
│ abc123def456... │ echo Hello World               │ completed    │ 1/3      │ 11/14/2025, 10:30:00│ 11/14/2025, 10:30:05│
│ def456ghi789... │ sleep 2                        │ completed    │ 1/3      │ 11/14/2025, 10:29:00│ 11/14/2025, 10:29:02│
└─────────────────┴────────────────────────────────┴──────────────┴──────────┴──────────────────────┴──────────────────────┘

Total: 2 jobs
```

## 🔗 Repository Structure

```
queuectl/
├── bin/
│   └── queuectl.js          # CLI entry point
├── src/
│   ├── queuectl.js          # Main orchestrator
│   ├── database.js          # SQLite database wrapper
│   ├── jobManager.js        # Job CRUD operations
│   ├── worker.js            # Job execution worker
│   └── configManager.js     # Configuration management
├── tests/
│   └── integration.test.js  # Integration tests
├── package.json
├── README.md
└── queuectl.db             # SQLite database (created automatically)
```

## 🎬 Demo Video

**[Demo Video Link]** - *Upload your demo video to Google Drive and replace this with the actual link*

The demo video shows:
- Complete CLI functionality walkthrough
- Job enqueuing and processing
- Worker management (start/stop)
- Retry mechanism with exponential backoff
- Dead Letter Queue operations
- Configuration management
- Data persistence across restarts

To record your own demo, run:
```bash
node demo.js
```

## 🧪 Validation & Testing

### Quick Validation
```bash
# Run comprehensive validation
npm run validate

# Run test scenarios
npm run test:scenarios

# Run unit tests
npm test
```

### Manual Testing Steps
1. **Install dependencies**: `npm install`
2. **Run validation script**: `node validate.js`
3. **Run test scenarios**: `node test-scenarios.js`
4. **Run live demo**: `node demo.js`

## 📋 Checklist Verification

- ✅ **Working CLI application (queuectl)** - Complete CLI with all required commands
- ✅ **Persistent job storage** - SQLite database with job persistence across restarts
- ✅ **Multiple worker support** - Parallel worker processes with job locking
- ✅ **Retry mechanism with exponential backoff** - `delay = base^attempts` seconds
- ✅ **Dead Letter Queue** - Failed jobs moved to DLQ after max retries
- ✅ **Configuration management** - Configurable retry count and backoff base
- ✅ **Clean CLI interface** - Help texts and user-friendly commands
- ✅ **Comprehensive README.md** - Complete documentation with examples
- ✅ **Code structured with clear separation of concerns** - Modular architecture
- ✅ **Testing/validation scripts** - Multiple test suites and validation tools

## 📊 Performance & Scalability

- **Concurrent Processing**: Multiple workers process jobs in parallel
- **Job Locking**: Prevents duplicate job execution
- **Efficient Polling**: Configurable polling intervals
- **Database Indexing**: Optimized queries with proper indexes
- **Memory Management**: Graceful shutdown and resource cleanup

## 🔒 Security Considerations

- **Command Execution**: Uses child_process.spawn with proper error handling
- **Input Validation**: JSON job data validation
- **SQL Injection Prevention**: Parameterized queries
- **Process Isolation**: Each job runs in isolated process
- **Graceful Error Handling**: Comprehensive error management

## 📝 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

---

**QueueCTL** - Simple, reliable, production-ready job queue system built for the Backend Developer Internship Assignment.