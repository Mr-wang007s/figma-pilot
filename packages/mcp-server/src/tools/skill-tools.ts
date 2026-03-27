import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import type { SkillRegistry } from '../skills/index.js';

/**
 * Create skill MCP tools bound to a SkillRegistry instance.
 *
 * These tools allow both internal Chat Agent and external MCP Agents
 * (Claude Code, Cursor) to discover and activate Skills through the
 * same unified path.
 *
 * Note: skill tools use a special `command: '__SKILL__'` marker.
 * They are NOT routed to the Figma plugin — they are handled directly
 * by the server. The createVibeDesignServer registers them with
 * custom handlers instead of the default CommandSender flow.
 */
export function createSkillTools(registry: SkillRegistry): ToolDefinition<ZodRawShape>[] {
  return [
    {
      name: 'list_skills',
      description: `List all available design workflow skills.

Skills are specialized instruction modules that provide step-by-step workflows for specific design tasks.
Call this tool to discover available skills, then use activate_skill() to load one.

Each skill includes:
- id: unique identifier (use this for activate_skill)
- name: human-readable name
- description: what the skill does
- type: "core" (always active) or "task" (activated on demand)`,
      schema: {},
      command: '__SKILL__' as never,
      transformResult: () => {
        const skills = registry.list();
        return {
          content: [{
            type: 'text' as const,
            text: JSON.stringify({ skills }, null, 2),
          }],
        };
      },
    },
    {
      name: 'activate_skill',
      description: `Activate a design workflow skill to get specialized instructions and design system context.

When a user's task matches a specific skill (e.g., creating designs, auditing consistency, syncing tokens),
activate that skill to receive:
1. Step-by-step workflow instructions tailored to the task
2. Pre-loaded design system context (components, variables, styles) if the skill requires it

After activation, follow the returned instructions to execute the task.
Use list_skills() first to see available skills.`,
      schema: {
        id: z.string().describe('The skill ID to activate (from list_skills output)'),
      },
      command: '__SKILL__' as never,
    },
  ];
}
