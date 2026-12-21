module.exports = {
  apps: [
    {
      name: 'check-news',
      script: './src/index.js',
      cwd: '/opt/check-news',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '400M',
      restart_delay: 5000,
      time: true,
      env: {
        NODE_ENV: 'production'
      }
    }
  ]
};
