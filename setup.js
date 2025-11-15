#!/usr/bin/env node

/**
 * QueueCTL Setup Script
 * Automated setup and verification for QueueCTL system
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');

class QueueCTLSetup {
  constructor() {
    this.steps = [];
    this.currentStep = 0;
  }

  log(message, type = 'info') {
    const colors = {
      info: chalk.blue,
      success: chalk.green,
      warning: chalk.yellow,
      error: chalk.red
    };
    console.log(colors[type](`${message}`));
  }

  async runCommand(command, args = [], options = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: options.silent ? 'pipe' : 'inherit',
        ...options
      });

      let stdout = '';
      let stderr = '';

      if (options.silent) {
        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });
      }

      child.on('close', (code) => {
        if (code === 0) {
          resolve({ code, stdout, stderr });
        } else {
          reject(new Error(`Command failed with code ${code}: ${stderr}`));
        }
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  }

  async checkNodeVersion() {
    this.log('\n🔍 Checking Node.js version...');
    
    try {
      const result = await this.runCommand('node', ['--version'], { silent: true });
      const version = result.stdout.trim();
      const majorVersion = parseInt(version.substring(1).split('.')[0]);
      
      if (majorVersion >= 14) {
        this.log(`✅ Node.js ${version} is compatible`, 'success');
        return true;
      } else {
        this.log(`❌ Node.js ${version} is too old. Please upgrade to v14 or higher`, 'error');
        return false;
      }
    } catch (error) {
      this.log('❌ Node.js not found. Please install Node.js v14 or higher', 'error');
      return false;
    }
  }

  async installDependencies() {
    this.log('\n📦 Installing dependencies...');
    
    try {
      await this.runCommand('npm', ['install']);
      this.log('✅ Dependencies installed successfully', 'success');
      return true;
    } catch (error) {
      this.log(`❌ Failed to install dependencies: ${error.message}`, 'error');
      return false;
    }
  }

  async makeExecutable() {
    this.log('\n🔧 Making CLI executable...');
    
    try {
      // On Windows, we don't need to chmod, but we can check if the file exists
      const cliPath = path.join(process.cwd(), 'bin', 'queuectl.js');
      if (fs.existsSync(cliPath)) {
        this.log('✅ CLI script is ready', 'success');
        return true;
      } else {
        this.log('❌ CLI script not found', 'error');
        return false;
      }
    } catch (error) {
      this.log(`❌ Failed to prepare CLI: ${error.message}`, 'error');
      return false;
    }
  }

  async testBasicFunctionality() {
    this.log('\n🧪 Testing basic functionality...');
    
    try {
      // Test help command
      await this.runCommand('node', ['bin/queuectl.js', '--help'], { silent: true });
      this.log('✅ CLI help command works', 'success');

      // Test status command
      await this.runCommand('node', ['bin/queuectl.js', 'status'], { silent: true });
      this.log('✅ Status command works', 'success');

      // Test config command
      await this.runCommand('node', ['bin/queuectl.js', 'config', 'get'], { silent: true });
      this.log('✅ Configuration system works', 'success');

      return true;
    } catch (error) {
      this.log(`❌ Basic functionality test failed: ${error.message}`, 'error');
      return false;
    }
  }

  async runValidation() {
    this.log('\n✅ Running comprehensive validation...');
    
    try {
      await this.runCommand('node', ['validate.js']);
      this.log('✅ All validation tests passed', 'success');
      return true;
    } catch (error) {
      this.log(`⚠️  Some validation tests failed. Check output above.`, 'warning');
      return false;
    }
  }

  async setupGlobalCLI() {
    this.log('\n🌐 Setting up global CLI access (optional)...');
    
    try {
      await this.runCommand('npm', ['link'], { silent: true });
      this.log('✅ Global CLI access configured. You can now use "queuectl" command globally', 'success');
      return true;
    } catch (error) {
      this.log('⚠️  Global CLI setup failed. You can still use "node bin/queuectl.js" to run commands', 'warning');
      return false;
    }
  }

  async cleanup() {
    this.log('\n🧹 Cleaning up setup artifacts...');
    
    const filesToClean = ['queuectl.db', 'test.db'];
    
    filesToClean.forEach(file => {
      if (fs.existsSync(file)) {
        try {
          fs.unlinkSync(file);
          this.log(`✅ Cleaned up ${file}`, 'success');
        } catch (error) {
          this.log(`⚠️  Could not clean up ${file}`, 'warning');
        }
      }
    });
  }

  async run() {
    console.log(chalk.bold.green('\n🚀 QueueCTL Setup & Installation'));
    console.log(chalk.bold.green('==================================\n'));
    
    let allPassed = true;

    // Step 1: Check Node.js version
    if (!await this.checkNodeVersion()) {
      allPassed = false;
    }

    // Step 2: Install dependencies
    if (allPassed && !await this.installDependencies()) {
      allPassed = false;
    }

    // Step 3: Make CLI executable
    if (allPassed && !await this.makeExecutable()) {
      allPassed = false;
    }

    // Step 4: Test basic functionality
    if (allPassed && !await this.testBasicFunctionality()) {
      allPassed = false;
    }

    // Step 5: Run validation
    if (allPassed) {
      await this.runValidation(); // Don't fail setup if validation fails
    }

    // Step 6: Setup global CLI (optional)
    if (allPassed) {
      await this.setupGlobalCLI(); // Don't fail setup if this fails
    }

    // Step 7: Cleanup
    await this.cleanup();

    // Final summary
    console.log(chalk.bold('\n📋 Setup Summary'));
    console.log('================');

    if (allPassed) {
      console.log(chalk.green('✅ QueueCTL setup completed successfully!'));
      console.log('\n🎉 You can now use QueueCTL:');
      console.log(chalk.blue('   node bin/queuectl.js --help'));
      console.log(chalk.blue('   node bin/queuectl.js status'));
      console.log(chalk.blue('   node demo.js  # Run live demo'));
      console.log(chalk.blue('   node test-scenarios.js  # Run test scenarios'));
      
      if (fs.existsSync('/usr/local/bin/queuectl') || process.platform === 'win32') {
        console.log(chalk.blue('   queuectl --help  # If global CLI is available'));
      }
    } else {
      console.log(chalk.red('❌ Setup encountered some issues.'));
      console.log('Please check the errors above and try again.');
    }

    console.log('\n📚 Next steps:');
    console.log('1. Read the README.md for detailed usage instructions');
    console.log('2. Run "node demo.js" to see QueueCTL in action');
    console.log('3. Try the example commands in the README');

    return allPassed;
  }
}

// Run setup if called directly
if (require.main === module) {
  const setup = new QueueCTLSetup();
  setup.run().then(success => {
    process.exit(success ? 0 : 1);
  }).catch(error => {
    console.error(chalk.red('Setup error:'), error);
    process.exit(1);
  });
}

module.exports = QueueCTLSetup;