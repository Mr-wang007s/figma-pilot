import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ZodRawShape } from 'zod';
import {
  VERSION,
  FigmaPilotError,
  SERVER_INSTRUCTIONS,
  defaultTransformResult,
} from '@figma-pilot/shared';
import type { ToolDefinition } from '@figma-pilot/shared';
import { TokenService } from '../token/token.service.js';
import { BridgeService } from '../bridge/bridge.service.js';
import { getCloudTools } from './tools/index.js';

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
    for (const [token, instance] of this.instances) {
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

    const server = new McpServer(
      { name: 'figma-pilot', version: VERSION },
      { instructions: SERVER_INSTRUCTIONS },
    );

    this.registerTools(server, token);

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

  /**
   * Register all Figma tools on a McpServer, using BridgeService for communication
   */
  private registerTools(server: McpServer, token: string): void {
    for (const tool of this.cloudTools) {
      const transformResult = tool.transformResult ?? defaultTransformResult;

      server.tool(
        tool.name,
        tool.description,
        tool.schema,
        async (params: Record<string, unknown>): Promise<CallToolResult> => {
          try {
            this.tokenService.refreshLastSeen(token);
            const transformedParams = tool.transformParams ? tool.transformParams(params) : params;
            const result = await this.bridgeService.sendCommand(
              token,
              tool.command,
              transformedParams,
              tool.timeout,
            );
            // ToolResult is structurally compatible with CallToolResult
            return transformResult(result) as CallToolResult;
          } catch (error) {
            const errMsg = error instanceof FigmaPilotError
              ? `[${error.code}] ${error.message}`
              : String(error);
            return {
              content: [{ type: 'text' as const, text: `Error: ${errMsg}` }],
              isError: true,
            };
          }
        },
      );
    }
  }
}
