export type OperationType = 'I' | 'U' | 'R' | 'M' | 'D' | 'C' | 'IMG';

export interface ParsedOperation {
  line: number;
  binding?: string;
  op: OperationType;
  target: string;
  args?: Record<string, unknown>;
  url?: string; // For IMG
}

const VALID_OPS = new Set<string>(['I', 'U', 'R', 'M', 'D', 'C', 'IMG']);

/**
 * Parse a batch design DSL string into operations.
 * Format: [binding=]OP(target[, {props}])
 * Example: frame1=I(body, {type: "FRAME", width: 400})
 */
export function parseBatchDSL(dsl: string): ParsedOperation[] {
  const lines = dsl.split('\n')
    .map((l, i) => ({ text: l.trim(), line: i + 1 }))
    .filter(({ text }) => text !== '' && !text.startsWith('//'));

  const operations: ParsedOperation[] = [];

  for (const { text, line } of lines) {
    try {
      const parsed = parseLine(text, line);
      operations.push(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw Object.assign(new Error(`Line ${line}: ${msg}`), { code: 'PARSE_ERROR', details: { line, text } });
    }
  }

  return operations;
}

function parseLine(text: string, line: number): ParsedOperation {
  let binding: string | undefined;
  let rest = text;

  // Check for binding: binding=OP(...)
  const bindingMatch = rest.match(/^([a-zA-Z_][a-zA-Z0-9_]*)=(.+)$/);
  if (bindingMatch) {
    binding = bindingMatch[1];
    rest = bindingMatch[2];
  }

  // Parse OP(args)
  const opMatch = rest.match(/^([A-Z]+)\((.+)\)$/s);
  if (!opMatch) {
    throw new Error(`Expected format: [binding=]OP(args), got: "${text}"`);
  }

  const op = opMatch[1];
  const argsStr = opMatch[2];

  if (!VALID_OPS.has(op)) {
    throw new Error(`Unknown operation "${op}". Valid operations: ${[...VALID_OPS].join(', ')}`);
  }

  const opType = op as OperationType;

  // Special handling for D(target) - no second arg
  if (opType === 'D') {
    return { line, binding, op: opType, target: argsStr.trim() };
  }

  // Special handling for C(target) - no second arg
  if (opType === 'C') {
    return { line, binding, op: opType, target: argsStr.trim() };
  }

  // Special handling for IMG(target, url)
  if (opType === 'IMG') {
    const commaIdx = argsStr.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('IMG requires two arguments: IMG(target, "url")');
    }
    const target = argsStr.slice(0, commaIdx).trim();
    const url = argsStr.slice(commaIdx + 1).trim().replace(/^["']|["']$/g, '');
    return { line, binding, op: opType, target, url };
  }

  // For I, U, R, M: OP(target, {props})
  // Find the first comma that separates target from props
  const commaIdx = findTopLevelComma(argsStr);
  if (commaIdx === -1) {
    // No props, just target
    return { line, binding, op: opType, target: argsStr.trim() };
  }

  const target = argsStr.slice(0, commaIdx).trim();
  const propsStr = argsStr.slice(commaIdx + 1).trim();

  let args: Record<string, unknown>;
  try {
    // Parse the JSON-like props object
    // Convert unquoted keys to quoted keys for JSON.parse
    const jsonStr = propsStr
      .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
      .replace(/'/g, '"');
    args = JSON.parse(jsonStr);
  } catch {
    throw new Error(`Failed to parse properties: ${propsStr}`);
  }

  return { line, binding, op: opType, target, args };
}

/** Find the first comma not inside braces/brackets/quotes */
function findTopLevelComma(str: string): number {
  let depth = 0;
  let inString = false;
  let stringChar = '';

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inString) {
      if (ch === stringChar && str[i - 1] !== '\\') inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      continue;
    }
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') depth--;
    else if (ch === ',' && depth === 0) return i;
  }
  return -1;
}

/** Validate binding references in a batch of operations */
export function validateBindings(operations: ParsedOperation[]): void {
  const bindings = new Set<string>(['body']); // 'body' is always available

  for (const op of operations) {
    // Check if target references a valid binding
    if (!op.target.includes(':') && !bindings.has(op.target)) {
      // Could be a nodeId (contains ':') or a binding name
      // If it doesn't look like a nodeId, it must be a binding
      if (!/^\d+:\d+$/.test(op.target)) {
        throw Object.assign(
          new Error(`Line ${op.line}: Unknown reference "${op.target}". Available bindings: ${[...bindings].join(', ')}`),
          { code: 'PARSE_ERROR' }
        );
      }
    }

    // Register the binding if present
    if (op.binding) {
      bindings.add(op.binding);
    }
  }
}
