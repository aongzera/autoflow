// pm2 keeps the EMCS worker alive: it restarts the process if it crashes.
// Start: npx pm2 start ecosystem.config.cjs    Logs: npx pm2 logs emcs-worker    Stop: npx pm2 delete emcs-worker
module.exports = {
    apps : [{
        name : "emcs-worker",
        script : "node_modules/tsx/dist/cli.mjs",  // not the .ts file: pm2 would compile that itself
        args : "src/worker/index.ts",
        interpreter : "node",
        autorestart : true,
        restart_delay : 5000,
        kill_timeout : 120000,  // give a running upload time to finish on stop
    }],
}
