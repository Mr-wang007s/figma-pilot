import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createVibeDesignServer, getCloudTools } from '@vibe-design/mcp-server';
import { TokenService } from '../token/token.service.js';
import { BridgeService } from '../bridge/bridge.service.js';

interface McpInstance {
  server: McpServer;
  transports: Map<string, StreamableHTTPServerTransport>;
  createdAt: number;
}

@Injectable()
export class McpService implements OnModuleDestroy {
  private readonly instances = new Map<string, McpInstance>();
  private readonly cloudTools = getCloudTools();

  constructor(
    private readonly tokenService: TokenService,
    private readonly bridgeService: BridgeService,
  ) {}

  onModuleDestroy() {
    for (const [, instance] of this.instances) {
      for (const transport of instance.transports.values()) {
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
      tools: this.cloudTools,
      sender: this.bridgeService.createSenderForToken(token),
      onBeforeToolCall: () => {
        this.tokenService.refreshLastSeen(token);
      },
    });

    instance = {
      server,
      transports: new Map(),
      createdAt: Date.now(),
    };
    this.instances.set(token, instance);

    console.log(`[MCP] Created McpServer instance for token ${token.substring(0, 8)}...`);
    return instance;
  }

  /**
   * Get or create a StreamableHTTPServerTransport for a session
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
    instance.transports.clear();
    this.instances.delete(token);
  }
}
