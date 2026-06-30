import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { setupWebSocket } from './relay/ws-setup.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Enable CORS
  const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim())
    : ['*'];

  app.enableCors({
    origin: corsOrigins,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Mcp-Session-Id'],
    exposedHeaders: ['Mcp-Session-Id'],
  });

  const port = parseInt(process.env.PORT || '3000', 10);
  await app.listen(port);

  // Setup WebSocket upgrade handling on the underlying HTTP server
  const httpServer = app.getHttpServer();
  const relayGateway = app.get((await import('./relay/relay.gateway.js')).RelayGateway);
  const tokenService = app.get((await import('./token/token.service.js')).TokenService);
  setupWebSocket(httpServer, relayGateway, tokenService);

  console.log(`[Cloud] vibe-design cloud service running on port ${port}`);
  console.log(`[Cloud] Health: http://localhost:${port}/health`);
  console.log(`[Cloud] MCP:    POST http://localhost:${port}/mcp?key=<API_KEY>`);
  console.log(`[Cloud] WS:     ws://localhost:${port}/ws?key=<API_KEY>`);
}

bootstrap().catch((err) => {
  console.error('[Cloud] Fatal error:', err);
  process.exit(1);
});
