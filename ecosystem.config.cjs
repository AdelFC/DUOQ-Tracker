/**
 * Configuration PM2
 *
 * npm ci && npm run build && pm2 start ecosystem.config.cjs
 */
module.exports = {
  apps: [
    {
      name: 'duoq-tracker',
      script: './dist/start.js',
      cwd: __dirname, // data/ et .env sont relatifs à la racine du projet
      instances: 1, // Un seul process : l'état est en mémoire

      env: { NODE_ENV: 'production' },

      error_file: 'logs/pm2-error.log',
      out_file: 'logs/pm2-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',

      kill_timeout: 10000, // Laisse le temps de sauvegarder l'état à l'arrêt
      max_memory_restart: '2G',
      restart_delay: 4000,
      exp_backoff_restart_delay: 100,
      min_uptime: '10s',
      max_restarts: 10,
    },
  ],
}
