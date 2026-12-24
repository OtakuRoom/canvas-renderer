// The native particle editor accepts mathematical expressions in t. Parse the
// same math vocabulary without executing code supplied by a scene.
type Expression = (t: number) => number;
type FunctionSpec = [minimum: number, maximum: number, evaluate: (...values: number[]) => number];
const constants = new Map<string, number>([
  ['E', Math.E], ['LN2', Math.LN2], ['LN10', Math.LN10], ['LOG2E', Math.LOG2E], ['LOG10E', Math.LOG10E],
  ['PI', Math.PI], ['SQRT1_2', Math.SQRT1_2], ['SQRT2', Math.SQRT2],
]);
const unaryFunctions = {abs: Math.abs, acos: Math.acos, acosh: Math.acosh, asin: Math.asin,
  asinh: Math.asinh, atan: Math.atan, atanh: Math.atanh, cbrt: Math.cbrt, ceil: Math.ceil,
  cos: Math.cos, cosh: Math.cosh, exp: Math.exp, expm1: Math.expm1, floor: Math.floor,
  fround: Math.fround, log: Math.log, log1p: Math.log1p, log10: Math.log10, log2: Math.log2,
  round: Math.round, sign: Math.sign, sin: Math.sin, sinh: Math.sinh, sqrt: Math.sqrt,
  tan: Math.tan, tanh: Math.tanh};
const functions = new Map<string, FunctionSpec>(Object.entries(unaryFunctions).map(([name, fn]) => [name, [1, 1, fn]]));
functions.set('atan2', [2, 2, Math.atan2]);
functions.set('pow', [2, 2, Math.pow]);
functions.set('max', [1, 16, Math.max]);
functions.set('min', [1, 16, Math.min]);
functions.set('hypot', [1, 16, Math.hypot]);
functions.set('random', [0, 0, Math.random]);

const maxLength = 512;
const maxDepth = 32;
const maxTokens = 256;

export function compilePathExpression(input: string): Expression {
  if (typeof input !== 'string' || input.length > maxLength) throw new SyntaxError('Invalid path expression');
  const source = input.trim();
  const pattern = /\s*(\d+(?:\.\d*)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|\*\*|[+\-*/(),])/y;
  const tokens: string[] = [];
  while (pattern.lastIndex < source.length) {
    const match = pattern.exec(source);
    if (!match || tokens.length >= maxTokens) throw new SyntaxError('Invalid path expression');
    tokens.push(match[1]);
  }
  let cursor = 0;
  const peek = () => tokens[cursor];
  const accept = (value: string): boolean => {
    if (peek() !== value) return false;
    cursor++;
    return true;
  };
  const requireToken = (value: string) => {
    if (!accept(value)) throw new SyntaxError('Invalid path expression');
  };
  const checkDepth = (depth: number) => {
    if (depth > maxDepth) throw new SyntaxError('Path expression too deeply nested');
  };

  // Precedence and associativity match ordinary arithmetic, including right-associative power.
  function expression(depth: number): Expression {
    checkDepth(depth);
    let lhs = product(depth);
    while (peek() === '+' || peek() === '-') {
      const operation = tokens[cursor++];
      const left = lhs;
      const right = product(depth);
      lhs = operation === '+' ? t => left(t) + right(t) : t => left(t) - right(t);
    }
    return lhs;
  }
  function product(depth: number): Expression {
    let lhs = signed(depth);
    while (peek() === '*' || peek() === '/') {
      const operation = tokens[cursor++];
      const left = lhs;
      const right = signed(depth);
      lhs = operation === '*' ? t => left(t) * right(t) : t => left(t) / right(t);
    }
    return lhs;
  }
  function signed(depth: number): Expression {
    checkDepth(depth);
    if (accept('+')) return signed(depth + 1);
    if (accept('-')) {
      const operand = signed(depth + 1);
      return t => -operand(t);
    }
    const left = atom(depth);
    if (!accept('**')) return left;
    const right = signed(depth + 1);
    return t => left(t) ** right(t);
  }
  function atom(depth: number): Expression {
    if (accept('(')) {
      const inner = expression(depth + 1);
      requireToken(')');
      return inner;
    }
    const token = tokens[cursor++];
    if (token === undefined) throw new SyntaxError('Invalid path expression');
    if (/^[.\d]/.test(token)) {
      const value = Number(token);
      if (!Number.isFinite(value)) throw new SyntaxError('Invalid path number');
      return () => value;
    }
    if (token === 't') return t => t;
    const constant = constants.get(token);
    if (constant !== undefined) return () => constant;
    const spec = functions.get(token);
    if (!spec) throw new SyntaxError('Unknown path function or constant');
    requireToken('(');
    const args: Expression[] = [];
    if (!accept(')')) {
      do {
        if (args.length >= spec[1]) throw new SyntaxError('Invalid path function argument count');
        args.push(expression(depth + 1));
      } while (accept(','));
      requireToken(')');
    }
    if (args.length < spec[0]) throw new SyntaxError('Invalid path function argument count');
    return t => spec[2](...args.map(arg => arg(t)));
  }
  const evaluate = expression(0);
  if (cursor !== tokens.length) throw new SyntaxError('Invalid path expression');
  return t => {
    const value = evaluate(t);
    return Number.isFinite(value) ? value : 0;
  };
}
