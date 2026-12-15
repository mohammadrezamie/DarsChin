import "dotenv/config";
// ============================================================================
// DARSCHYN (درس‌چین) - Backend Server Entry Point (Express + Vite)
// ============================================================================

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { db } from './server/db/database';
import { authRouter } from './server/routes/auth';
import { otpRouter } from './server/routes/otp';
import { academicRouter } from './server/routes/academic';
import { curriculumRouter } from './server/routes/curriculum';
import { studentRouter } from './server/routes/student';
import { offeringsRouter } from './server/routes/offerings';
import { importsRouter } from './server/routes/imports';
import { syncRouter } from './server/routes/sync';
import { eligibilityRouter } from './server/routes/eligibility';
import { demandRouter } from './server/routes/demand';
import {dispatchAnnouncementBatch} from './server/sms/queue';
import { smsCenterRouter } from './server/routes/sms-center';
import { assertTurnstileConfiguration, turnstilePublicConfiguration } from './server/security/turnstile';
import { adminRouter } from './server/routes/admin';
import { adminManagementRouter } from './server/routes/admin-management';
import { supportRouter } from './server/routes/support';
import { logger } from './server/utils/logger';
import { securityHeaders } from './server/middleware/security-headers';
import { blockPrivateBuildArtifacts } from './server/middleware/public-static';
import { createGuestAbuseLimiters } from './server/middleware/guest-abuse';
import { assertInstanceAccessConfiguration, instanceAccessGate } from './server/middleware/instance-access';
import { assertRuntimeSecurityConfiguration } from './server/security/runtime-config';
import { publicExtensionAssets } from './server/security/extension-public-files';
import { approvedExtensionStaticGate, approvedMockPortalStaticGate } from './server/middleware/approved-static';
import { apiErrorHandler } from './server/middleware/api-error';
import {createPeriodicTask,createRuntimeShutdown} from './server/runtime/lifecycle';

async function startServer() {
  // Reject invalid private-instance settings before touching the database.
  assertInstanceAccessConfiguration();
  assertRuntimeSecurityConfiguration();
  // Initialize and seed database
  await db.init(true);

  const app = express();
  // Only the local reverse proxy may supply a client IP. Never use trust proxy
  // = true: an Internet client could spoof X-Forwarded-For to evade limits.
  app.set('trust proxy', process.env.NODE_ENV === 'production' ? 'loopback' : false);
  const guestLimits = createGuestAbuseLimiters();
  const configuredPort = process.env.PORT ?? '3000';
  const PORT = Number.parseInt(configuredPort, 10);
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error(`Invalid PORT value: ${configuredPort}`);
  }
  // In production, expose the Node process only to the local reverse proxy by default.
  // Development remains reachable on the LAN/container interface unless HOST is set.
  const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');

  assertTurnstileConfiguration();
  app.use(securityHeaders);
  let shutdown:ReturnType<typeof createRuntimeShutdown>|undefined;
  // A keep-alive request that reaches middleware during drain must not start
  // new work, even before the listener has finished closing.
  app.use((_req,res,next)=>{
    if(!shutdown?.isDraining())return next();
    res.setHeader('Connection','close');
    res.setHeader('Cache-Control','no-store');
    return res.status(503).json({success:false,error:'سرویس در حال توقف ایمن است؛ دوباره تلاش کنید.'});
  });
  // JSON Body Parser with limit for batch imports (2MB is sufficient for text data and prevents OOM)
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  // Enforce per-installation API access policy without changing normal multiuser defaults.
  // Mount on /api so every case-insensitive API alias is gated before routers.
  app.use('/api', instanceAccessGate);

  // Health check route with diagnostics
  app.get('/api/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const memoryUsage = process.memoryUsage();
    res.json({ 
      status: 'ok', 
      product: 'درس‌چین', 
      version: '3.3.6',
      releaseSha: /^[a-f0-9]{7,40}$/i.test(process.env.DARSCHYN_RELEASE_SHA || '')
        ? process.env.DARSCHYN_RELEASE_SHA
        : 'unidentified',
      uptime: process.uptime(),
      memory: {
        rssMb: Math.round(memoryUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      }
    });
  });

  app.get('/api/security/challenge', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: { ...turnstilePublicConfiguration(), registrationOtpRequired: process.env.DARSCHYN_REGISTRATION_OTP_REQUIRED === 'true' } });
  });

  // Throttle before CAPTCHA generation or expensive password/SMS handlers.
  // Each policy has its own counter. Health, static pages and logged-in
  // application APIs are deliberately unaffected.
  app.get('/api/auth/otp/captcha/generate', guestLimits.captcha);
  app.post('/api/auth/login', guestLimits.login);
  app.post('/api/auth/register', guestLimits.register);
  app.post('/api/auth/otp/send', guestLimits.otpSend);
  app.post('/api/auth/otp/verify', guestLimits.otpVerify);
  app.post('/api/auth/recover-password', guestLimits.passwordRecovery);
  app.get('/api/extension/download', guestLimits.extensionDownload);

  // Register API routes
  app.use('/api/auth', authRouter);
  app.use('/api/auth/otp', otpRouter);
  app.use('/api/academic', academicRouter);
  app.use('/api/curriculum', curriculumRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/offerings', offeringsRouter);
  app.use('/api/imports', importsRouter);
  app.use('/api/sync', syncRouter);
  app.use('/api/eligibility', eligibilityRouter);
  app.use('/api/demand', demandRouter);
  app.use('/api/sms-center', smsCenterRouter);
  app.use('/api/admin', adminRouter);
app.use('/api/admin-management', adminManagementRouter);
  app.use('/api/support', supportRouter);

  // Frontend-only previews have no such endpoint and must not offer a broken download.
  app.get('/api/extension/availability', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ available: true });
  });

  // Extension ZIP Download Endpoint
  app.get('/api/extension/download', async (req, res) => {
    try {
      const { ZipArchive } = await import('archiver');
      const archive = new ZipArchive({ zlib: { level: 9 } });
      const extDir = path.join(process.cwd(), 'extension');
      // Verify every asset BEFORE streaming. Never archive arbitrary files on disk.
      const files = publicExtensionAssets(extDir);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename=darschyn-chrome-extension-v3.3.6.zip');

      archive.pipe(res);
      for (const file of files) archive.file(file.absolutePath, { name: file.archiveName });

      await archive.finalize();
    } catch {
      logger.warn('Extension archive request failed', { code: 'EXTENSION_ARCHIVE_ERROR' });
      if (!res.headersSent) {
        res.status(503).json({ success: false, error: 'دانلود افزونه در دسترس نیست.' });
      } else {
        res.destroy();
      }
    }
  });

  // Serve only reviewed public assets: a production machine may contain
  // unrelated keys, backups or generated files inside these directories.
  const extensionPath = path.join(process.cwd(), 'extension');
  const mockPortalPath = path.join(process.cwd(), 'mock-educational-system');
  app.use('/extension-files', approvedExtensionStaticGate(extensionPath));
  app.use('/extension-files', express.static(extensionPath, { dotfiles: 'deny', fallthrough: false }));
  app.use('/mock-portal-static', approvedMockPortalStaticGate(mockPortalPath));
  app.use('/mock-portal-static', express.static(mockPortalPath, { dotfiles: 'deny', fallthrough: false }));

  // Global API error handler
  app.use('/api', apiErrorHandler);

  // Handle 404 for API routes explicitly to avoid Vite serving index.html
  app.use('/api', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ success: false, error: 'مسیر مورد نظر یافت نشد' });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Public React files and the *private* Express bundle share dist/.
    // Deny requests for server.cjs / .map and other sensitive artifacts first.
    app.use(blockPrivateBuildArtifacts);
    app.use(express.static(distPath, { dotfiles: 'deny' }));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`[درس‌چین] Server running on http://${HOST}:${PORT}`);
  });

  // One dispatcher per single-process installation. No provider call without a queued Root-confirmed campaign.
  const dispatcher=createPeriodicTask(dispatchAnnouncementBatch,()=>logger.warn('SMS dispatch paused after storage failure',{code:'SMS_DISPATCH_ERROR'}));
  const lifecycle=createRuntimeShutdown(server,()=>dispatcher.stop());
  shutdown=lifecycle;
  server.once('close',()=>{void dispatcher.stop();});
  // Vite development owns its own lifecycle. The direct production process
  // has a 15-second drain budget inside the systemd 20-second stop window.
  if(process.env.NODE_ENV==='production'){
    const stop=()=>{
      if(lifecycle.isDraining())return;
      logger.info('Server shutdown started',{code:'SERVER_DRAIN_STARTED'});
      void lifecycle.stop().then(outcome=>{
        if(outcome==='drained'){
          logger.info('Server listener and dispatcher drained',{code:'SERVER_DRAIN_COMPLETE'});
          // Let other live Node handles finish naturally, under the external
          // process manager's stop deadline. Do not exit(0) over pending I/O.
          return;
        }
        logger.error('Server drain did not complete',{code:outcome==='deadline'?'SERVER_DRAIN_DEADLINE':'SERVER_DRAIN_FAILED'});
        process.exit(1);
      }).catch(()=>{logger.error('Server drain failed',{code:'SERVER_DRAIN_FAILED'});process.exit(1);});
    };
    process.on('SIGTERM',stop);
    process.on('SIGINT',stop);
  }
  server.on('error', (err) => {
    logger.error('Server listener failed', {
      error: err.message,
      host: HOST,
      port: PORT,
    });
    process.exitCode = 1;
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  // A failed bootstrap must be visible to systemd, health gates and CI. A
  // silent exit code 0 previously masked failures in the VPS service.
  process.exitCode = 1;
});
