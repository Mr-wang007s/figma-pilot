/**
 * Skill system types.
 *
 * A Skill is a composable instruction module (Markdown + YAML frontmatter)
 * that provides task-specific workflows and design system context for the Agent.
 */

/** Context types that a Skill can request for pre-loading */
export type ContextType = 'components' | 'variables' | 'styles';

/** Skill type: core (always-on) or task (activated on demand) */
export type SkillType = 'core' | 'task';

/**
 * Full Skill definition, parsed from a Markdown file with YAML frontmatter.
 */
export interface Skill {
  /** Unique identifier (from frontmatter `id`) */
  id: string;
  /** Human-readable display name */
  name: string;
  /** One-line description for list_skills output */
  description: string;
  /** Skill category */
  type: SkillType;
  /** If true, instructions are always injected into System Prompt */
  alwaysOn: boolean;
  /** Design system context to pre-load when activated */
  context: ContextType[];
  /** The Markdown body (workflow instructions) */
  instructions: string;
}

/**
 * Lightweight summary returned by list_skills.
 */
export interface SkillSummary {
  id: string;
  name: string;
  description: string;
  type: SkillType;
}

/**
 * Result of activating a Skill — instructions + optional pre-loaded context.
 */
export interface ActivatedSkill {
  skill: Skill;
  designContext?: {
    components?: unknown;
    variables?: unknown;
    styles?: unknown;
  };
}

/**
 * YAML frontmatter schema expected in Skill .md files.
 */
export interface SkillFrontmatter {
  id: string;
  name: string;
  description: string;
  type?: SkillType;
  alwaysOn?: boolean;
  context?: ContextType[];
}
