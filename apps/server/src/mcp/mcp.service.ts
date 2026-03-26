import { Injectable, Inject, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import type { Response } from 'express';
import { join } from 'node:path';
import { createVibeDesignServer, getTools, SkillRegistry } from '@vibe-design/mcp-server';
import { TokenService } from '../token/token.service.js';
import { BridgeService } from '../bridge/bridge.service.js';

interface McpInstance {
  server: McpServer;
  transports: Map<string, StreamableHTTPServerTransport>;
  legacyTransports: Map<string, SSEServerTransport>;
  createdAt: number;
}

@Injectable()
export class McpService implements OnModuleDestroy, OnModuleInit {
  private readonly instances = new Map<string, McpInstance>();
  private readonly tools = getTools();
  private readonly skillRegistry = new SkillRegistry();

  constructor(
    @Inject(TokenService) private readonly tokenService: TokenService,
    @Inject(BridgeService) private readonly bridgeService: BridgeService,
  ) {}

  onModuleInit() {
    const skillsDir = join(process.cwd(), 'skills');
    this.skillRegistry.loadFromDirectory(skillsDir);
    console.log(`[MCP] Loaded ${this.skillRegistry.size} skill(s) for MCP tools`);
  }

  onModuleDestroy() {
    for (const [, instance] of this.instances) {
      for (const transport of instance.transports.values()) {
        transport.close();
      }
      for (const transport of instance.legacyTransports.values()) {
        transport.close();
      }
    }
    this.instances.clear();
  }

  /**
   * Get or create a McpServer instance for a given token
   */
  getOrCreateServer(token: string): McpInstance {
    let instance = this.instances.get(token);
    if (instance) return instance;

    // Use the shared factory to create a fully-configured MCP server
    const server = createVibeDesignServer({
      tools: this.tools,
      sender: this.bridgeService.createSenderForToken(token),
      onBeforeToolCall: () => {
        this.tokenService.refreshLastSeen(token);
      },
      skillRegistry: this.skillRegistry,
    });

    instance = {
      server,
      transports: new Map(),
      legacyTransports: new Map(),
      createdAt: Date.now(),
    };
    this.instances.set(token, instance);

    console.log(`[MCP] Created McpServer instance for token ${token.substring(0, 8)}...`);
    return instance;
  }

  /**
   * Get or create a StreamableHTTPServerTransport for a session (new protocol)
   */
  async getOrCreateTransport(
    token: string,
    sessionId?: string,
  ): Promise<{ instance: McpInstance; transport: StreamableHTTPServerTransport }> {
    const instance = this.getOrCreateServer(token);

    if (sessionId && instance.transports.has(sessionId)) {
      return { instance, transport: instance.transports.get(sessionId)! };
    }

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => `${token}_${Date.now().toString(36)}`,
    });

    await instance.server.connect(transport);

    return { instance, transport };
  }

  /**
   * Store a transport by its session ID
   */
  storeTransport(token: string, sessionId: string, transport: StreamableHTTPServerTransport): void {
    const instance = this.instances.get(token);
    if (instance) {
      instance.transports.set(sessionId, transport);
    }
  }

  /**
   * Create a legacy SSE transport (old protocol) — one per GET connection
   */
  async createLegacyTransport(
    token: string,
    res: Response,
  ): Promise<{ transport: SSEServerTransport; server: McpServer }> {
    const instance = this.getOrCreateServer(token);

    // The POST endpoint for legacy SSE messages is the same path with ?sessionId=
    const transport = new SSEServerTransport(`/mcp/${token}`, res);

    // Store by the auto-generated sessionId
    instance.legacyTransports.set(transport.sessionId, transport);

    // Clean up on close
    transport.onclose = () => {
      instance.legacyTransports.delete(transport.sessionId);
      console.log(`[MCP] Legacy SSE session closed for token ${token.substring(0, 8)}...`);
    };

    // Need a dedicated McpServer per SSE connection since SSEServerTransport
    // is 1:1 with a server. Create a new one for the legacy transport.
    const server = createVibeDesignServer({
      tools: this.tools,
      sender: this.bridgeService.createSenderForToken(token),
      onBeforeToolCall: () => {
        this.tokenService.refreshLastSeen(token);
      },
      skillRegistry: this.skillRegistry,
    });

    return { transport, server };
  }

  /**
   * Get a legacy SSE transport by sessionId
   */
  getLegacyTransport(token: string, sessionId: string): SSEServerTransport | undefined {
    const instance = this.instances.get(token);
    return instance?.legacyTransports.get(sessionId);
  }

  /**
   * Close a specific session
   */
  closeSession(token: string, sessionId: string): void {
    const instance = this.instances.get(token);
    if (!instance) return;

    const transport = instance.transports.get(sessionId);
    if (transport) {
      transport.close();
      instance.transports.delete(sessionId);
    }

    const legacyTransport = instance.legacyTransports.get(sessionId);
    if (legacyTransport) {
      legacyTransport.close();
      instance.legacyTransports.delete(sessionId);
    }
  }

  /**
   * Close all sessions for a token
   */
  closeAllSessions(token: string): void {
    const instance = this.instances.get(token);
    if (!instance) return;

    for (const transport of instance.transports.values()) {
      transport.close();
    }
    for (const transport of instance.legacyTransports.values()) {
      transport.close();
    }
    instance.transports.clear();
    instance.legacyTransports.clear();
    this.instances.delete(token);
  }
}
