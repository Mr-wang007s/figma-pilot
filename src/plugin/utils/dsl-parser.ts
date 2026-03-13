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
    args = parseJSObject(propsStr);
  } catch (_e) {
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

// ── JS-like object parser (handles unquoted keys & values) ──────────

/**
 * Parse a JS-like object literal string into a plain object.
 * Supports: unquoted keys, unquoted string values (e.g. SOLID, #FF0000),
 * numbers, booleans, null, nested objects and arrays.
 */
function parseJSObject(str: string): Record<string, unknown> {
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
      throw new Error(`Expected '${expected}' at position ${pos}, got '${ch || 'EOF'}'`);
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
    // Collect characters until we hit a delimiter
    let atom = '';
    while (pos < str.length) {
      const ch = str[pos];
      if (ch === ',' || ch === '}' || ch === ']' || ch === ')') break;
      // Stop at ':' only if inside an object key context — but here we're parsing values,
      // so allow ':' only within something like #FF:AA? No — just break at known delimiters.
      atom += ch;
      pos++;
    }
    atom = atom.trim();

    if (atom === '') throw new Error(`Unexpected end of input at position ${pos}`);
    if (atom === 'true') return true;
    if (atom === 'false') return false;
    if (atom === 'null') return null;

    // Try number
    const num = Number(atom);
    if (!isNaN(num) && atom !== '') return num;

    // Otherwise treat as unquoted string (e.g. SOLID, #FFFFFF, FRAME)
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
    throw new Error(`Unexpected character '${str[pos]}' at position ${pos} after object end`);
  }
  return result;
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
