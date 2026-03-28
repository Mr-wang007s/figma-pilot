export type OperationType = 'I' | 'U' | 'R' | 'M' | 'D' | 'C' | 'IMG';

export interface ParsedOperation {
  line: number;
  binding?: string;
  op: OperationType;
  target: string;
  args?: Record<string, unknown>;
  secondArg?: string;  // For C(source, parent, ...) and M(node, parent, ...)
  thirdArg?: unknown;  // For M(node, parent, index)
  url?: string;        // For IMG
}

const VALID_OPS = new Set<string>(['I', 'U', 'R', 'M', 'D', 'C', 'IMG']);

/**
 * Parse a batch design DSL string into operations.
 * Format: [binding=]OP(target[, args...])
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
  // Must be careful not to match M(16:4,...)  as binding="M(16" 
  const bindingMatch = rest.match(/^([a-zA-Z_][a-zA-Z0-9_]*)=([A-Z]+\(.+)$/s);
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

  // Special handling for D(target) - single arg
  if (opType === 'D') {
    return { line, binding, op: opType, target: stripQuotes(argsStr.trim()) };
  }

  // Special handling for IMG(target, type, prompt) 
  if (opType === 'IMG') {
    const parts = splitTopLevelArgs(argsStr);
    if (parts.length < 3) {
      throw new Error('IMG requires three arguments: IMG(target, type, prompt)');
    }
    const target = resolveBindingExpression(parts[0].trim());
    const url = stripQuotes(parts.slice(2).join(',').trim()); // prompt might contain commas
    return { line, binding, op: opType, target, url };
  }

  // Special handling for C(source, parent, {overrides?})
  if (opType === 'C') {
    const parts = splitTopLevelArgs(argsStr);
    const target = resolveBindingExpression(parts[0].trim());
    let secondArg: string | undefined;
    let args: Record<string, unknown> | undefined;

    if (parts.length >= 2) {
      const second = parts[1].trim();
      if (second.startsWith('{')) {
        // C(source, {overrides})
        args = parseJSObject(second);
      } else {
        // C(source, parent, ...)
        secondArg = resolveBindingExpression(second);
      }
    }
    if (parts.length >= 3 && !args) {
      const third = parts[2].trim();
      if (third.startsWith('{')) {
        args = parseJSObject(third);
      }
    }
    return { line, binding, op: opType, target, secondArg, args };
  }

  // Special handling for M(nodeId, parent?, index?)
  if (opType === 'M') {
    const parts = splitTopLevelArgs(argsStr);
    const target = resolveBindingExpression(parts[0].trim());
    let secondArg: string | undefined;
    let thirdArg: unknown;
    let args: Record<string, unknown> | undefined;

    if (parts.length >= 2) {
      const second = parts[1].trim();
      if (second.startsWith('{')) {
        args = parseJSObject(second);
      } else {
        secondArg = resolveBindingExpression(second);
      }
    }
    if (parts.length >= 3) {
      const third = parts[2].trim();
      if (third.startsWith('{')) {
        args = parseJSObject(third);
      } else {
        const num = Number(third);
        thirdArg = isNaN(num) ? third : num;
      }
    }
    return { line, binding, op: opType, target, secondArg, thirdArg, args };
  }

  // For I, U, R: OP(target, {props})
  const commaIdx = findTopLevelComma(argsStr);
  if (commaIdx === -1) {
    // No props, just target
    return { line, binding, op: opType, target: resolveBindingExpression(argsStr.trim()) };
  }

  const target = resolveBindingExpression(argsStr.slice(0, commaIdx).trim());
  const propsStr = argsStr.slice(commaIdx + 1).trim();

  let args: Record<string, unknown>;
  try {
    args = parseJSObject(propsStr);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Failed to parse properties: ${msg}\n  Input: ${propsStr}`);
  }

  return { line, binding, op: opType, target, args };
}

/** Resolve binding expressions like `foo+"/bar"` → concatenated string */
function resolveBindingExpression(expr: string): string {
  // Simple case: no + operator
  if (!expr.includes('+')) {
    return stripQuotes(expr);
  }

  // Concatenation: split on + and join
  // This creates a placeholder that will be resolved later by the executor
  // For now, just return the expression — the executor handles binding resolution
  return expr;
}

/** Strip surrounding quotes from a string */
function stripQuotes(s: string): string {
  const trimmed = s.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || 
      (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/** Split arguments at top-level commas (not inside brackets/quotes) */
function splitTopLevelArgs(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inString = false;
  let stringChar = '';
  let current = '';

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];

    if (inString) {
      current += ch;
      if (ch === stringChar && str[i - 1] !== '\\') inString = false;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      current += ch;
      continue;
    }

    if (ch === '{' || ch === '[' || ch === '(') {
      depth++;
      current += ch;
    } else if (ch === '}' || ch === ']' || ch === ')') {
      depth--;
      current += ch;
    } else if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.trim()) parts.push(current);
  return parts;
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

// ── JS-like object parser (handles unquoted keys & values) ──────────

/**
 * Parse a JS-like object literal string into a plain object.
 * Supports: unquoted keys, unquoted string values (e.g. SOLID, FRAME),
 * hex color strings (#FF0000), numbers, booleans, null, nested objects and arrays.
 */
export function parseJSObject(str: string): Record<string, unknown> {
  let pos = 0;

  function skipWhitespace() {
    while (pos < str.length && /\s/.test(str[pos])) pos++;
  }

  function peek(): string {
    return str[pos] ?? '';
  }

  function consume(expected?: string): string {
    const ch = str[pos];
    if (expected && ch !== expected) {
      throw new Error(`Expected '${expected}' at position ${pos}, got '${ch || 'EOF'}' in: ...${str.slice(Math.max(0, pos - 20), pos + 20)}...`);
    }
    pos++;
    return ch;
  }

  function parseString(quote: string): string {
    consume(quote);
    let result = '';
    while (pos < str.length && str[pos] !== quote) {
      if (str[pos] === '\\') {
        pos++; // skip backslash
        const esc = str[pos];
        if (esc === 'n') result += '\n';
        else if (esc === 't') result += '\t';
        else if (esc === '\\') result += '\\';
        else if (esc === quote) result += quote;
        else result += esc;
      } else {
        result += str[pos];
      }
      pos++;
    }
    consume(quote);
    return result;
  }

  function parseValue(): unknown {
    skipWhitespace();
    const ch = peek();

    // String
    if (ch === '"' || ch === "'") return parseString(ch);

    // Array
    if (ch === '[') return parseArray();

    // Object
    if (ch === '{') return parseObject();

    // Number, boolean, null, or unquoted string/identifier
    return parseAtom();
  }

  function parseAtom(): unknown {
    skipWhitespace();
    let atom = '';
    
    // Handle negative numbers
    if (str[pos] === '-') {
      atom += '-';
      pos++;
    }

    while (pos < str.length) {
      const ch = str[pos];
      // Stop at delimiters that end an atom value
      if (ch === ',' || ch === '}' || ch === ']' || ch === ')') break;
      // Stop at whitespace only if we have content already
      if (/\s/.test(ch) && atom.length > 0) {
        // Peek ahead — if next non-whitespace is a delimiter, stop
        let ahead = pos + 1;
        while (ahead < str.length && /\s/.test(str[ahead])) ahead++;
        if (ahead >= str.length || ',}])'.includes(str[ahead])) break;
        // Otherwise it might be part of a multi-word value, but that's unusual
        break;
      }
      if (/\s/.test(ch)) { pos++; continue; }
      atom += ch;
      pos++;
    }

    atom = atom.trim();

    if (atom === '') throw new Error(`Unexpected end of input at position ${pos}`);
    if (atom === 'true') return true;
    if (atom === 'false') return false;
    if (atom === 'null') return null;

    // Try number (integers and floats)
    const num = Number(atom);
    if (!isNaN(num) && atom !== '') return num;

    // Otherwise treat as unquoted string (e.g. SOLID, HORIZONTAL, #FFFFFF, FRAME)
    return atom;
  }

  function parseArray(): unknown[] {
    consume('[');
    const arr: unknown[] = [];
    skipWhitespace();
    if (peek() === ']') { consume(']'); return arr; }

    arr.push(parseValue());
    skipWhitespace();
    while (peek() === ',') {
      consume(',');
      skipWhitespace();
      if (peek() === ']') break; // trailing comma
      arr.push(parseValue());
      skipWhitespace();
    }
    consume(']');
    return arr;
  }

  function parseObject(): Record<string, unknown> {
    consume('{');
    const obj: Record<string, unknown> = {};
    skipWhitespace();
    if (peek() === '}') { consume('}'); return obj; }

    parseKeyValue(obj);
    skipWhitespace();
    while (peek() === ',') {
      consume(',');
      skipWhitespace();
      if (peek() === '}') break; // trailing comma
      parseKeyValue(obj);
      skipWhitespace();
    }
    consume('}');
    return obj;
  }

  function parseKeyValue(obj: Record<string, unknown>) {
    skipWhitespace();
    let key: string;
    const ch = peek();
    if (ch === '"' || ch === "'") {
      key = parseString(ch);
    } else {
      // Unquoted key — collect until ':'
      key = '';
      while (pos < str.length && str[pos] !== ':') {
        key += str[pos];
        pos++;
      }
      key = key.trim();
    }
    skipWhitespace();
    consume(':');
    const value = parseValue();
    obj[key] = value;
  }

  skipWhitespace();
  const result = parseObject();
  skipWhitespace();
  if (pos < str.length) {
    // Allow trailing content for error tolerance
    console.warn(`[DSL Parser] Unexpected content after object end at position ${pos}: "${str.slice(pos, pos + 30)}"`);
  }
  return result;
}

/** Validate binding references in a batch of operations.
 * This is a SOFT validation — it catches obvious typos in binding names
 * but allows through node IDs, quoted strings, and path expressions.
 */
export function validateBindings(operations: ParsedOperation[]): void {
  const knownBindings = new Set<string>(['body', 'document']);

  for (const op of operations) {
    const targets = [op.target];
    if (op.secondArg) targets.push(op.secondArg);

    for (const rawTarget of targets) {
      // Handle binding expressions with + operator
      const parts = rawTarget.includes('+') ? rawTarget.split('+').map(s => s.trim()) : [rawTarget];

      for (const part of parts) {
        const cleaned = part.replace(/^["']|["']$/g, '');
        // Skip empty, string literals, known bindings
        if (cleaned === '') continue;
        if ((part.startsWith('"') && part.endsWith('"')) || (part.startsWith("'") && part.endsWith("'"))) continue;
        if (knownBindings.has(cleaned)) continue;
        // NodeId patterns: "16:4", "16:4/childName", paths with slashes
        if (/\d+:\d+/.test(cleaned)) continue;
        // Path starting with "/" — it's a path relative to a binding (handled by + concat)
        if (cleaned.startsWith('/')) continue;
        // Short identifiers (< 3 chars) could be binding typos — but also could be single-char IDs
        // Just let them through to get runtime errors with better context
        if (cleaned.length <= 2) continue;

        // This looks like a binding reference — check if it's defined
        // Only flag it if it looks like a valid identifier (not a complex expression)
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleaned)) {
          throw Object.assign(
            new Error(`Line ${op.line}: Unknown reference "${cleaned}". Available bindings: ${[...knownBindings].join(', ')}`),
            { code: 'PARSE_ERROR' }
          );
        }
        // Otherwise it might be a node ID or other reference — let executor handle it
      }
    }

    // Register the binding if present
    if (op.binding) {
      knownBindings.add(op.binding);
    }
  }
}
