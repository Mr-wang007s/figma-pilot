import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { CommandType } from '@vibe-design/shared';
import type { CommandSender } from '../command-sender.js';
import type {
  Skill,
  SkillSummary,
  ActivatedSkill,
  SkillFrontmatter,
  ContextType,
} from './types.js';

/**
 * SkillRegistry — loads, indexes, and activates Skill files.
 *
 * Skills are Markdown files with YAML frontmatter stored on the filesystem.
 * The registry is loaded once at startup and provides:
 *   - list() → lightweight summaries for MCP list_skills tool
 *   - get(id) → full Skill by ID
 *   - activate(id, sender?) → Skill + pre-loaded design system context
 *   - getAlwaysOnSkills() → core skills for System Prompt injection
 */
export class SkillRegistry {
  private readonly skills = new Map<string, Skill>();

  /**
   * Load all .md files from a directory (recursively) and parse them as Skills.
   */
  loadFromDirectory(dirPath: string): void {
    this.walkDirectory(dirPath);
  }

  /**
   * List all registered Skills as lightweight summaries.
   */
  list(): SkillSummary[] {
    return Array.from(this.skills.values()).map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      type: s.type,
    }));
  }

  /**
   * Get a full Skill by ID.
   */
  get(id: string): Skill | undefined {
    return this.skills.get(id);
  }

  /**
   * Get all always-on Skills (type: core, alwaysOn: true).
   */
  getAlwaysOnSkills(): Skill[] {
    return Array.from(this.skills.values()).filter((s) => s.alwaysOn);
  }

  /**
   * Activate a Skill: return its instructions and pre-load design system context.
   *
   * If a CommandSender is provided and the Skill declares context requirements,
   * the registry will pre-load the requested data (components, variables, styles)
   * via the sender before returning.
   */
  async activate(id: string, sender?: CommandSender): Promise<ActivatedSkill> {
    const skill = this.skills.get(id);
    if (!skill) {
      throw new Error(`Skill not found: "${id}". Available: ${Array.from(this.skills.keys()).join(', ')}`);
    }

    const result: ActivatedSkill = { skill };

    if (sender && skill.context.length > 0) {
      result.designContext = await this.loadDesignContext(sender, skill.context);
    }

    return result;
  }

  /**
   * Get the number of registered Skills.
   */
  get size(): number {
    return this.skills.size;
  }

  // ── Private helpers ───────────────────────────────

  private walkDirectory(dirPath: string): void {
    let entries: string[];
    try {
      entries = readdirSync(dirPath);
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = join(dirPath, entry);
      const stat = statSync(fullPath);

      if (stat.isDirectory()) {
        this.walkDirectory(fullPath);
      } else if (extname(entry) === '.md') {
        this.loadSkillFile(fullPath);
      }
    }
  }

  private loadSkillFile(filePath: string): void {
    try {
      const content = readFileSync(filePath, 'utf-8');
      const skill = this.parseSkillMarkdown(content);
      if (skill) {
        this.skills.set(skill.id, skill);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[SkillRegistry] Failed to load ${filePath}: ${msg}`);
    }
  }

  /**
   * Parse a Markdown file with YAML frontmatter into a Skill.
   *
   * Expected format:
   * ```
   * ---
   * id: my-skill
   * name: My Skill
   * description: Does something
   * type: task
   * alwaysOn: false
   * context:
   *   - components
   *   - variables
   * ---
   *
   * # Markdown body here...
   * ```
   */
  private parseSkillMarkdown(content: string): Skill | null {
    const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
    if (!fmMatch) {
      console.warn('[SkillRegistry] No frontmatter found, skipping');
      return null;
    }

    const frontmatterStr = fmMatch[1];
    const body = fmMatch[2].trim();

    const fm = this.parseYamlFrontmatter(frontmatterStr);
    if (!fm.id || !fm.name) {
      console.warn('[SkillRegistry] Frontmatter missing required id/name, skipping');
      return null;
    }

    return {
      id: fm.id,
      name: fm.name,
      description: fm.description ?? '',
      type: fm.type ?? 'task',
      alwaysOn: fm.alwaysOn ?? false,
      context: fm.context ?? [],
      instructions: body,
    };
  }

  /**
   * Minimal YAML frontmatter parser (avoids adding a yaml dependency).
   * Handles simple key: value and key: [array] forms.
   */
  private parseYamlFrontmatter(yamlStr: string): SkillFrontmatter {
    const result: Record<string, unknown> = {};
    const lines = yamlStr.split('\n');
    let currentKey = '';
    let currentArray: string[] | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;

      // Array item: "  - value"
      if (trimmed.startsWith('- ') && currentArray !== null) {
        currentArray.push(trimmed.slice(2).trim());
        continue;
      }

      // Flush any pending array
      if (currentArray !== null) {
        result[currentKey] = currentArray;
        currentArray = null;
      }

      // Key: value pair
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) continue;

      const key = trimmed.slice(0, colonIdx).trim();
      const value = trimmed.slice(colonIdx + 1).trim();

      if (value === '') {
        // Start of an array or object
        currentKey = key;
        currentArray = [];
      } else if (value === 'true') {
        result[key] = true;
      } else if (value === 'false') {
        result[key] = false;
      } else {
        result[key] = value;
      }
    }

    // Flush final array
    if (currentArray !== null) {
      result[currentKey] = currentArray;
    }

    return result as unknown as SkillFrontmatter;
  }

  /**
   * Pre-load design system context by calling Figma plugin commands via sender.
   */
  private async loadDesignContext(
    sender: CommandSender,
    contextTypes: ContextType[],
  ): Promise<ActivatedSkill['designContext']> {
    const ctx: ActivatedSkill['designContext'] = {};

    const loaders: Array<{ type: ContextType; command: string; key: keyof NonNullable<ActivatedSkill['designContext']> }> = [
      { type: 'components', command: CommandType.GET_LOCAL_COMPONENTS, key: 'components' },
      { type: 'variables', command: CommandType.GET_VARIABLES, key: 'variables' },
      { type: 'styles', command: CommandType.GET_LOCAL_STYLES, key: 'styles' },
    ];

    const promises = loaders
      .filter((l) => contextTypes.includes(l.type))
      .map(async (l) => {
        try {
          const result = await sender.sendCommand(l.command as import('@vibe-design/shared').CommandType);
          ctx[l.key] = result;
        } catch {
          // Non-fatal: design context is best-effort
        }
      });

    await Promise.all(promises);
    return ctx;
  }
}
