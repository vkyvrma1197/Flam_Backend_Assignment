# QueueCTL Architecture & Design

## 🏗️ System Architecture

QueueCTL is built with a modular, production-ready architecture that separates concerns and ensures maintainability.

### Core Components

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   CLI Interface │    │   QueueCTL      │    │   Database      │
│   (bin/queuectl)│───▶│   Orchestrator  │───▶│   (SQLite)      │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                              │
                              ▼
                    ┌─────────────────┐
                    │   JobManager    │
                    │   Worker        │
                    │   ConfigManager │
                    └─────────────────┘
```

### Component Responsibilities

#### 1. CLI Interface (`bin/queuectl.js`)
- **Purpose**: Command-line interface and argument parsing
- **Responsibilities**:
  - Parse CLI commands and arguments
  - Route commands to appropriate handlers
  - Format and display output
  - Handle graceful shutdown signals

#### 2. QueueCTL Orchestrator (`src/queuectl.js`)
- **Purpose**: Main system coordinator
- **Responsibilities**:
  - Initialize all subsystems
  - Coordinate between components
  - Manage worker lifecycle
  - Handle system-wide operations

#### 3. Database Layer (`src/database.js`)
- **Purpose**: Data persistence abstraction
- **Responsibilities**:
  - SQLite database operations
  - Connection management
  - Query execution with proper error handling
  - Database schema management

#### 4. Job Manager (`src/jobManager.js`)
- **Purpose**: Job lifecycle management
- **Responsibilities**:
  - Job CRUD operations
  - State transitions
  - Retry logic with exponential backoff
  - Dead Letter Queue management
  - Job locking for concurrency

#### 5. Worker (`src/worker.js`)
- **Purpose**: Job execution engine
- **Responsibilities**:
  - Job polling and execution
  - Command execution with proper isolation
  - Error handling and reporting
  - Graceful shutdown handling

#### 6. Configuration Manager (`src/configManager.js`)
- **Purpose**: System configuration management
- **Responsibilities**:
  - Configuration validation
  - Default value management
  - Runtime configuration updates

## 🔄 Job Lifecycle Flow

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│   PENDING   │───▶│ PROCESSING  │───▶│ COMPLETED   │
└─────────────┘    └─────────────┘    └─────────────┘
       │                  │
       │                  ▼
       │           ┌─────────────┐    ┌─────────────┐
       └──────────▶│   FAILED    │───▶│    DEAD     │
                   └─────────────┘    └─────────────┘
                          │                  ▲
                          └──────────────────┘
                         (after max retries)
```

### State Transitions

1. **PENDING → PROCESSING**: Worker picks up job and locks it
2. **PROCESSING → COMPLETED**: Job executes successfully (exit code 0)
3. **PROCESSING → FAILED**: Job fails but has retries remaining
4. **FAILED → PROCESSING**: Retry time reached, job becomes available again
5. **FAILED → DEAD**: Max retries exceeded, job moves to DLQ
6. **DEAD → PENDING**: Manual retry from DLQ

## 🔒 Concurrency & Locking

### Job Locking Strategy
- **Optimistic Locking**: Jobs are locked by updating state to 'processing'
- **Atomic Operations**: Database updates use transactions
- **Race Condition Prevention**: Multiple workers can't process same job

### Worker Coordination
```sql
-- Atomic job locking query
UPDATE jobs 
SET state = 'processing', updated_at = ? 
WHERE id = ? AND state IN ('pending', 'failed')
```

## 📊 Data Model

### Jobs Table Schema
```sql
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,              -- Unique job identifier
  command TEXT NOT NULL,            -- Shell command to execute
  state TEXT NOT NULL DEFAULT 'pending', -- Job state
  attempts INTEGER DEFAULT 0,       -- Current attempt count
  max_retries INTEGER DEFAULT 3,    -- Maximum retry attempts
  created_at TEXT NOT NULL,         -- Job creation timestamp
  updated_at TEXT NOT NULL,         -- Last update timestamp
  next_retry_at TEXT,              -- Next retry time (for backoff)
  output TEXT,                     -- Job execution output
  error TEXT                       -- Error message if failed
);
```

### Configuration Table Schema
```sql
CREATE TABLE config (
  key TEXT PRIMARY KEY,            -- Configuration key
  value TEXT NOT NULL              -- Configuration value
);
```

## ⚡ Performance Optimizations

### Database Indexes
```sql
CREATE INDEX idx_jobs_state ON jobs(state);
CREATE INDEX idx_jobs_next_retry ON jobs(next_retry_at);
CREATE INDEX idx_jobs_created ON jobs(created_at);
```

### Polling Strategy
- **Configurable Intervals**: Adjustable polling frequency
- **Efficient Queries**: Index-optimized job retrieval
- **Backoff Handling**: Time-based retry scheduling

## 🔄 Retry Mechanism

### Exponential Backoff Implementation
```javascript
// Formula: delay = base^attempts seconds
const backoffBase = await configManager.getBackoffBase(); // default: 2
const delaySeconds = Math.pow(backoffBase, attempts);
const nextRetryTime = new Date(Date.now() + (delaySeconds * 1000));
```

### Example Retry Schedule (base=2)
- Attempt 1: Immediate
- Attempt 2: 2¹ = 2 seconds delay
- Attempt 3: 2² = 4 seconds delay
- Attempt 4: 2³ = 8 seconds delay
- After max retries: Move to DLQ

## 🛡️ Error Handling

### Command Execution
- **Process Isolation**: Each job runs in separate child process
- **Timeout Protection**: Configurable execution timeouts
- **Exit Code Handling**: Success/failure based on exit codes
- **Error Capture**: Both stdout and stderr captured

### System Resilience
- **Graceful Degradation**: System continues if individual jobs fail
- **Worker Recovery**: Workers restart on unexpected errors
- **Database Recovery**: Connection retry logic
- **Signal Handling**: Proper SIGINT/SIGTERM handling

## 🔧 Configuration System

### Configurable Parameters
| Parameter | Default | Description |
|-----------|---------|-------------|
| max-retries | 3 | Maximum retry attempts |
| backoff-base | 2 | Exponential backoff multiplier |
| worker-timeout | 300 | Job timeout in seconds |
| poll-interval | 1000 | Worker polling interval (ms) |

### Configuration Validation
- **Type Checking**: Numeric values validated
- **Range Validation**: Sensible limits enforced
- **Runtime Updates**: Configuration changes take effect immediately

## 🚀 Scalability Considerations

### Current Limitations
- **Single Machine**: Designed for single-node deployment
- **SQLite Constraints**: Limited concurrent write performance
- **Memory Usage**: All job data stored in database

### Potential Enhancements
- **Distributed Workers**: Redis-based job queue
- **Database Scaling**: PostgreSQL/MySQL support
- **Job Prioritization**: Priority queue implementation
- **Monitoring**: Metrics and health checks

## 🔍 Testing Strategy

### Test Coverage
1. **Unit Tests**: Individual component testing
2. **Integration Tests**: End-to-end workflow testing
3. **Scenario Tests**: Real-world use case validation
4. **Performance Tests**: Load and stress testing

### Test Categories
- **Functional**: Core feature validation
- **Reliability**: Error handling and recovery
- **Concurrency**: Multi-worker scenarios
- **Persistence**: Data durability testing

## 📈 Monitoring & Observability

### Built-in Monitoring
- **Job Statistics**: Count by state
- **Worker Status**: Active worker tracking
- **Error Tracking**: Failed job analysis
- **Performance Metrics**: Execution times

### Logging Strategy
- **Structured Logging**: Consistent log format
- **Log Levels**: Info, warning, error categorization
- **Worker Identification**: Unique worker IDs
- **Job Tracing**: Complete job lifecycle logging

## 🔮 Future Enhancements

### Planned Features
- **Web Dashboard**: Real-time monitoring UI
- **Job Scheduling**: Delayed job execution
- **Job Dependencies**: Job chaining support
- **Metrics Export**: Prometheus integration
- **Clustering**: Multi-node support

### Architecture Evolution
- **Microservices**: Component separation
- **Event-Driven**: Pub/sub architecture
- **Cloud Native**: Kubernetes deployment
- **API Gateway**: REST API interface

---

This architecture provides a solid foundation for a production-ready job queue system while maintaining simplicity and reliability.