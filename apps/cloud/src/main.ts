import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { setupWebSocket } from './relay/ws-setup.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Enable CORS — use `true` (reflect origin) when no restriction is set
  const corsOrigins: boolean | string[] = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim())
    : true;

  app.enableCors({
    origin: corsOrigins,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Mcp-Session-Id'],
    exposedHeaders: ['Mcp-Session-Id'],
    credentials: true,
  });

  const port = parseInt(process.env.PORT || '3000', 10);
  await app.listen(port);

  // Setup WebSocket upgrade handling on the underlying HTTP server
  const httpServer = app.getHttpServer();
  const relayGateway = app.get((await import('./relay/relay.gateway.js')).RelayGateway);
  setupWebSocket(httpServer, relayGateway);

  console.log(`[Cloud] vibe-design cloud service running on port ${port}`);
  console.log(`[Cloud] Health: http://localhost:${port}/health`);
  console.log(`[Cloud] MCP:    POST http://localhost:${port}/mcp/:token`);
  console.log(`[Cloud] WS:     ws://localhost:${port}/ws/:token`);
}

bootstrap().catch((err) => {
  console.error('[Cloud] Fatal error:', err);
  process.exit(1);
});
