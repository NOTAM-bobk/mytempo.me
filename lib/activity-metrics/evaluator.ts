import {
  CUSTOM_METRIC_CODE_MAX,
  CUSTOM_METRIC_SERIES_MAX_POINTS,
  type CustomMetricInput,
  type CustomMetricPoint,
  type CustomMetricResult,
} from "@/lib/activity-files/custom-metrics";

/**
 * Server-side evaluator for custom metric formulas.
 *
 * Formulas never reach `eval` or `new Function`. This module parses a small,
 * safe subset of JavaScript and walks the syntax tree with its own limits:
 *
 * - No globals except Math, Number, isFinite, parseFloat, parseInt, the
 *   formula helpers, and the injected `fit` and `summary` data.
 * - No network, timers, storage, DOM, imports, or prototype access.
 * - Arrays and objects are plain values created inside the evaluator. Input
 *   data is deep-copied first, so a formula can never touch host objects.
 * - Every expression and loop step costs one step, and each call costs one
 *   unit of depth. Runaway formulas stop with a clear message.
 *
 * Supported syntax: comments, number and string literals, arrays, objects,
 * arrows, function declarations and expressions, const/let/var, if/else,
 * for, for...of, while, do...while, break, continue, return, ternary,
 * logical and nullish operators, assignments, and the common array, string,
 * and number methods. Template literals, classes, async code, spread, and
 * destructuring are rejected with a short message.
 */

/** Safe, user-facing formula error. Messages are shown in the app as-is. */
export class CustomMetricError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomMetricError";
  }
}

const MAX_STEPS = 3_000_000;
const MAX_CALL_DEPTH = 64;
const MAX_ARRAY_LENGTH = 150_000;
const MAX_STRING_LENGTH = 200_000;

/* -------------------------------------------------------------------------- */
/* Tokens                                                                     */
/* -------------------------------------------------------------------------- */

type TokenType = "number" | "string" | "ident" | "punct" | "eof";

type Token = {
  type: TokenType;
  value: string;
  /** Parsed number value for number tokens. */
  number?: number;
  line: number;
};

const PUNCTUATION = [
  ">>>=",
  "===",
  "!==",
  "**=",
  "??=",
  "&&=",
  "||=",
  "<<=",
  ">>=",
  ">>>",
  "...",
  "=>",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "??",
  "++",
  "--",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**",
  "<<",
  ">>",
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "=",
  "!",
  "?",
  ":",
  ";",
  ",",
  ".",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  "&",
  "|",
  "^",
  "~",
];

function syntaxError(line: number, message: string): CustomMetricError {
  return new CustomMetricError(`Syntax error on line ${line}: ${message}`);
}

function isIdentifierStart(char: string): boolean {
  return (
    (char >= "a" && char <= "z") ||
    (char >= "A" && char <= "Z") ||
    char === "_" ||
    char === "$"
  );
}

function isIdentifierPart(char: string): boolean {
  return isIdentifierStart(char) || (char >= "0" && char <= "9");
}

function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  let line = 1;
  const length = source.length;

  while (index < length) {
    const char = source[index]!;
    if (char === "\n") {
      line += 1;
      index += 1;
      continue;
    }
    if (char === " " || char === "\t" || char === "\r" || char === "\f") {
      index += 1;
      continue;
    }
    // Line comment.
    if (char === "/" && source[index + 1] === "/") {
      while (index < length && source[index] !== "\n") index += 1;
      continue;
    }
    // Block comment.
    if (char === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2);
      if (end === -1) throw syntaxError(line, "this comment is not closed.");
      for (let i = index; i < end; i += 1) {
        if (source[i] === "\n") line += 1;
      }
      index = end + 2;
      continue;
    }
    // Number literal.
    if (isDigit(char) || (char === "." && isDigit(source[index + 1] ?? ""))) {
      let end = index;
      while (end < length && isDigit(source[end] ?? "")) end += 1;
      if (source[end] === ".") {
        end += 1;
        while (end < length && isDigit(source[end] ?? "")) end += 1;
      }
      if (source[end] === "e" || source[end] === "E") {
        let expEnd = end + 1;
        if (source[expEnd] === "+" || source[expEnd] === "-") expEnd += 1;
        if (isDigit(source[expEnd] ?? "")) {
          while (expEnd < length && isDigit(source[expEnd] ?? "")) expEnd += 1;
          end = expEnd;
        }
      }
      const raw = source.slice(index, end);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw syntaxError(line, `the number ${raw} is too large.`);
      }
      tokens.push({ type: "number", value: raw, number: value, line });
      index = end;
      // Reject hex, binary, bigint, and numeric separators nearby.
      if (isIdentifierStart(source[index] ?? "")) {
        throw syntaxError(line, `unexpected text after the number ${raw}.`);
      }
      continue;
    }
    // String literal.
    if (char === '"' || char === "'") {
      const quote = char;
      let end = index + 1;
      let value = "";
      let closed = false;
      while (end < length) {
        const current = source[end]!;
        if (current === "\n") break;
        if (current === "\\") {
          const escaped = source[end + 1];
          if (escaped === undefined) break;
          if (escaped === "n") value += "\n";
          else if (escaped === "t") value += "\t";
          else if (escaped === "r") value += "\r";
          else if (escaped === "b") value += "\b";
          else if (escaped === "f") value += "\f";
          else if (escaped === "v") value += "\v";
          else if (escaped === "0") value += "\0";
          else if (escaped === "u") {
            const hex = source.slice(end + 2, end + 6);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
              throw syntaxError(line, "the string has an invalid \\u escape.");
            }
            value += String.fromCharCode(parseInt(hex, 16));
            end += 4;
          } else if (escaped === "x") {
            const hex = source.slice(end + 2, end + 4);
            if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
              throw syntaxError(line, "the string has an invalid \\x escape.");
            }
            value += String.fromCharCode(parseInt(hex, 16));
            end += 2;
          } else {
            value += escaped;
          }
          end += 2;
          continue;
        }
        if (current === quote) {
          closed = true;
          end += 1;
          break;
        }
        value += current;
        end += 1;
      }
      if (!closed) throw syntaxError(line, "a string is not closed.");
      tokens.push({ type: "string", value, line });
      index = end;
      continue;
    }
    if (char === "`") {
      throw syntaxError(
        line,
        "template strings are not supported. Use quotes and + instead.",
      );
    }
    // Identifier or keyword.
    if (isIdentifierStart(char)) {
      let end = index + 1;
      while (end < length && isIdentifierPart(source[end] ?? "")) end += 1;
      tokens.push({ type: "ident", value: source.slice(index, end), line });
      index = end;
      continue;
    }
    // Punctuation.
    let matched: string | null = null;
    for (const candidate of PUNCTUATION) {
      if (source.startsWith(candidate, index)) {
        matched = candidate;
        break;
      }
    }
    if (!matched) {
      throw syntaxError(line, `unexpected character "${char}".`);
    }
    tokens.push({ type: "punct", value: matched, line });
    index += matched.length;
  }

  tokens.push({ type: "eof", value: "", line });
  return tokens;
}

/* -------------------------------------------------------------------------- */
/* Syntax tree                                                                */
/* -------------------------------------------------------------------------- */

type Expr =
  | { type: "Literal"; value: number | string | boolean | null | undefined }
  | { type: "Identifier"; name: string; line: number }
  | { type: "ArrayExpression"; elements: Expr[] }
  | {
      type: "ObjectExpression";
      properties: Array<{ key: string; value: Expr }>;
    }
  | { type: "UnaryExpression"; operator: string; argument: Expr }
  | {
      type: "UpdateExpression";
      operator: "++" | "--";
      argument: Expr;
      prefix: boolean;
      line: number;
    }
  | { type: "BinaryExpression"; operator: string; left: Expr; right: Expr }
  | {
      type: "LogicalExpression";
      operator: "&&" | "||" | "??";
      left: Expr;
      right: Expr;
    }
  | { type: "ConditionalExpression"; test: Expr; consequent: Expr; alternate: Expr }
  | {
      type: "AssignmentExpression";
      operator: string;
      left: Expr;
      right: Expr;
      line: number;
    }
  | { type: "MemberExpression"; object: Expr; property: Expr; computed: boolean }
  | { type: "CallExpression"; callee: Expr; arguments: Expr[]; line: number }
  | {
      type: "ArrowFunctionExpression";
      params: string[];
      expression: boolean;
      body: Expr | Stmt[];
    }
  | {
      type: "FunctionExpression";
      name: string | null;
      params: string[];
      body: Stmt[];
    };

type VarKind = "const" | "let" | "var";

type Stmt =
  | { type: "EmptyStatement" }
  | { type: "ExpressionStatement"; expression: Expr }
  | {
      type: "VariableDeclaration";
      kind: VarKind;
      declarations: Array<{ id: string; init: Expr | null }>;
    }
  | { type: "BlockStatement"; body: Stmt[] }
  | {
      type: "IfStatement";
      test: Expr;
      consequent: Stmt;
      alternate: Stmt | null;
    }
  | {
      type: "ForStatement";
      init: Stmt | null;
      test: Expr | null;
      update: Expr | null;
      body: Stmt;
    }
  | {
      type: "ForOfStatement";
      kind: VarKind;
      name: string;
      iterable: Expr;
      body: Stmt;
    }
  | { type: "WhileStatement"; test: Expr; body: Stmt }
  | { type: "DoWhileStatement"; body: Stmt; test: Expr }
  | { type: "ReturnStatement"; argument: Expr | null }
  | { type: "BreakStatement" }
  | { type: "ContinueStatement" }
  | { type: "FunctionDeclaration"; name: string; params: string[]; body: Stmt[] };

const UNSUPPORTED_KEYWORDS = new Set([
  "class",
  "import",
  "export",
  "async",
  "await",
  "yield",
  "switch",
  "case",
  "default",
  "try",
  "catch",
  "finally",
  "throw",
  "new",
  "delete",
  "with",
  "debugger",
  "this",
  "super",
  "void",
  "in",
  "instanceof",
]);

const ASSIGNMENT_OPERATORS = new Set([
  "=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**=",
  "&&=",
  "||=",
  "??=",
]);

/* -------------------------------------------------------------------------- */
/* Parser                                                                     */
/* -------------------------------------------------------------------------- */

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token {
    const index = Math.min(this.pos + offset, this.tokens.length - 1);
    return this.tokens[index]!;
  }

  private next(): Token {
    const token = this.peek();
    if (token.type !== "eof") this.pos += 1;
    return token;
  }

  private isPunct(value: string): boolean {
    const token = this.peek();
    return token.type === "punct" && token.value === value;
  }

  private isIdent(value: string): boolean {
    const token = this.peek();
    return token.type === "ident" && token.value === value;
  }

  private matchPunct(value: string): boolean {
    if (!this.isPunct(value)) return false;
    this.pos += 1;
    return true;
  }

  private expectPunct(value: string): void {
    if (!this.isPunct(value)) {
      this.fail(`expected "${value}"`);
    }
    this.pos += 1;
  }

  private fail(message: string, line = this.peek().line): never {
    throw syntaxError(line, `${message}.`);
  }

  private parseIdentifier(what: string): string {
    const token = this.peek();
    if (token.type !== "ident") this.fail(`expected ${what}`);
    this.pos += 1;
    return token.value;
  }

  parseProgram(): Stmt[] {
    const body: Stmt[] = [];
    while (this.peek().type !== "eof") {
      body.push(this.parseStatement());
    }
    return body;
  }

  private parseBlock(): Stmt[] {
    this.expectPunct("{");
    const body: Stmt[] = [];
    while (!this.isPunct("}")) {
      if (this.peek().type === "eof") this.fail('expected "}"');
      body.push(this.parseStatement());
    }
    this.expectPunct("}");
    return body;
  }

  private parseStatement(): Stmt {
    const token = this.peek();
    if (token.type === "punct") {
      if (token.value === ";") {
        this.pos += 1;
        return { type: "EmptyStatement" };
      }
      if (token.value === "{") {
        return { type: "BlockStatement", body: this.parseBlock() };
      }
    }
    if (token.type === "ident") {
      switch (token.value) {
        case "const":
        case "let":
        case "var": {
          this.pos += 1;
          const declaration = this.parseVariableDeclarationTail(token.value);
          this.matchPunct(";");
          return declaration;
        }
        case "if":
          return this.parseIf();
        case "for":
          return this.parseFor();
        case "while": {
          this.pos += 1;
          this.expectPunct("(");
          const test = this.parseExpression();
          this.expectPunct(")");
          const body = this.parseStatement();
          return { type: "WhileStatement", test, body };
        }
        case "do": {
          this.pos += 1;
          const body = this.parseStatement();
          if (!this.isIdent("while")) this.fail('expected "while"');
          this.pos += 1;
          this.expectPunct("(");
          const test = this.parseExpression();
          this.expectPunct(")");
          this.matchPunct(";");
          return { type: "DoWhileStatement", body, test };
        }
        case "return": {
          this.pos += 1;
          let argument: Expr | null = null;
          if (
            !this.isPunct(";") &&
            !this.isPunct("}") &&
            this.peek().type !== "eof"
          ) {
            argument = this.parseExpression();
          }
          this.matchPunct(";");
          return { type: "ReturnStatement", argument };
        }
        case "break":
          this.pos += 1;
          this.matchPunct(";");
          return { type: "BreakStatement" };
        case "continue":
          this.pos += 1;
          this.matchPunct(";");
          return { type: "ContinueStatement" };
        case "function": {
          this.pos += 1;
          const name = this.parseIdentifier("a function name");
          const params = this.parseParams();
          const body = this.parseBlock();
          return { type: "FunctionDeclaration", name, params, body };
        }
        default:
          if (UNSUPPORTED_KEYWORDS.has(token.value)) {
            this.fail(`"${token.value}" is not supported in server formulas`);
          }
      }
    }
    const expression = this.parseExpression();
    this.matchPunct(";");
    return { type: "ExpressionStatement", expression };
  }

  private parseVariableDeclarationTail(kind: VarKind): Stmt {
    const declarations: Array<{ id: string; init: Expr | null }> = [];
    for (;;) {
      const id = this.parseIdentifier("a variable name");
      let init: Expr | null = null;
      if (this.matchPunct("=")) {
        init = this.parseAssignment();
      }
      declarations.push({ id, init });
      if (!this.matchPunct(",")) break;
    }
    return { type: "VariableDeclaration", kind, declarations };
  }

  private parseIf(): Stmt {
    this.pos += 1;
    this.expectPunct("(");
    const test = this.parseExpression();
    this.expectPunct(")");
    const consequent = this.parseStatement();
    let alternate: Stmt | null = null;
    if (this.isIdent("else")) {
      this.pos += 1;
      alternate = this.parseStatement();
    }
    return { type: "IfStatement", test, consequent, alternate };
  }

  private parseFor(): Stmt {
    this.pos += 1;
    if (this.isIdent("await")) {
      this.fail('"for await" is not supported in server formulas');
    }
    this.expectPunct("(");
    // for (const item of list)
    if (
      (this.isIdent("const") || this.isIdent("let") || this.isIdent("var")) &&
      this.peek(1).type === "ident" &&
      this.peek(2).type === "ident" &&
      this.peek(2).value === "of"
    ) {
      const kind = this.next().value as VarKind;
      const name = this.next().value;
      this.next(); // "of"
      const iterable = this.parseExpression();
      this.expectPunct(")");
      const body = this.parseStatement();
      return { type: "ForOfStatement", kind, name, iterable, body };
    }
    let init: Stmt | null = null;
    if (!this.isPunct(";")) {
      if (this.isIdent("const") || this.isIdent("let") || this.isIdent("var")) {
        const kind = this.next().value as VarKind;
        init = this.parseVariableDeclarationTail(kind);
      } else {
        init = { type: "ExpressionStatement", expression: this.parseExpression() };
      }
    }
    this.expectPunct(";");
    let test: Expr | null = null;
    if (!this.isPunct(";")) test = this.parseExpression();
    this.expectPunct(";");
    let update: Expr | null = null;
    if (!this.isPunct(")")) update = this.parseExpression();
    this.expectPunct(")");
    const body = this.parseStatement();
    return { type: "ForStatement", init, test, update, body };
  }

  private parseParams(): string[] {
    this.expectPunct("(");
    const params: string[] = [];
    while (!this.isPunct(")")) {
      if (this.isPunct("...") || this.isPunct("{") || this.isPunct("[")) {
        this.fail("spread and destructuring are not supported in formulas");
      }
      params.push(this.parseIdentifier("a parameter name"));
      if (this.matchPunct(",")) continue;
      break;
    }
    this.expectPunct(")");
    return params;
  }

  private parseExpression(): Expr {
    return this.parseAssignment();
  }

  private parseAssignment(): Expr {
    const left = this.parseConditional();
    const token = this.peek();
    if (token.type === "punct" && ASSIGNMENT_OPERATORS.has(token.value)) {
      if (left.type !== "Identifier" && left.type !== "MemberExpression") {
        this.fail("the left side of an assignment must be a variable", token.line);
      }
      this.pos += 1;
      const operator = token.value;
      const right = this.parseAssignment();
      return {
        type: "AssignmentExpression",
        operator,
        left,
        right,
        line: token.line,
      };
    }
    return left;
  }

  private parseConditional(): Expr {
    const test = this.parseBinaryLevel(0);
    if (!this.matchPunct("?")) return test;
    const consequent = this.parseAssignment();
    this.expectPunct(":");
    const alternate = this.parseAssignment();
    return { type: "ConditionalExpression", test, consequent, alternate };
  }

  private parseBinaryLevel(level: number): Expr {
    const LEVELS: readonly (readonly string[])[] = [
      ["??"],
      ["||"],
      ["&&"],
      ["===", "!==", "==", "!="],
      ["<", "<=", ">", ">="],
      ["+", "-"],
      ["*", "/", "%"],
    ];
    const operators = LEVELS[level];
    if (!operators) return this.parseExponent();
    let left = this.parseBinaryLevel(level + 1);
    for (;;) {
      const token = this.peek();
      if (token.type !== "punct" || !operators.includes(token.value)) {
        return left;
      }
      this.pos += 1;
      const right = this.parseBinaryLevel(level + 1);
      left =
        token.value === "&&" || token.value === "||" || token.value === "??"
          ? {
              type: "LogicalExpression",
              operator: token.value,
              left,
              right,
            }
          : { type: "BinaryExpression", operator: token.value, left, right };
    }
  }

  private parseExponent(): Expr {
    const left = this.parseUnary();
    if (this.matchPunct("**")) {
      const right = this.parseExponent();
      return { type: "BinaryExpression", operator: "**", left, right };
    }
    return left;
  }

  private parseUnary(): Expr {
    const token = this.peek();
    if (
      token.type === "punct" &&
      (token.value === "!" ||
        token.value === "-" ||
        token.value === "+" ||
        token.value === "++" ||
        token.value === "--")
    ) {
      this.pos += 1;
      const argument = this.parseUnary();
      if (token.value === "++" || token.value === "--") {
        if (argument.type !== "Identifier" && argument.type !== "MemberExpression") {
          this.fail("++ and -- need a variable", token.line);
        }
        return {
          type: "UpdateExpression",
          operator: token.value,
          argument,
          prefix: true,
          line: token.line,
        };
      }
      return { type: "UnaryExpression", operator: token.value, argument };
    }
    if (this.isIdent("typeof")) {
      this.pos += 1;
      return {
        type: "UnaryExpression",
        operator: "typeof",
        argument: this.parseUnary(),
      };
    }
    if (this.isIdent("await") || this.isIdent("void") || this.isIdent("delete") || this.isIdent("new")) {
      this.fail(`"${token.value}" is not supported in server formulas`);
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    const expr = this.parseCallMember();
    const token = this.peek();
    if (
      token.type === "punct" &&
      (token.value === "++" || token.value === "--")
    ) {
      if (expr.type !== "Identifier" && expr.type !== "MemberExpression") {
        this.fail("++ and -- need a variable", token.line);
      }
      this.pos += 1;
      return {
        type: "UpdateExpression",
        operator: token.value,
        argument: expr,
        prefix: false,
        line: token.line,
      };
    }
    return expr;
  }

  private parseCallMember(): Expr {
    let expr = this.parsePrimary();
    for (;;) {
      if (this.matchPunct(".")) {
        const property = this.parseIdentifier("a property name");
        expr = {
          type: "MemberExpression",
          object: expr,
          property: { type: "Identifier", name: property, line: this.peek().line },
          computed: false,
        };
        continue;
      }
      if (this.matchPunct("[")) {
        const property = this.parseExpression();
        this.expectPunct("]");
        expr = {
          type: "MemberExpression",
          object: expr,
          property,
          computed: true,
        };
        continue;
      }
      if (this.isPunct("(")) {
        const line = this.peek().line;
        this.pos += 1;
        const args: Expr[] = [];
        while (!this.isPunct(")")) {
          if (this.isPunct("...")) {
            this.fail("spread arguments are not supported in formulas");
          }
          args.push(this.parseAssignment());
          if (!this.matchPunct(",")) break;
        }
        this.expectPunct(")");
        expr = { type: "CallExpression", callee: expr, arguments: args, line };
        continue;
      }
      return expr;
    }
  }

  /** Checks whether the "(" at the cursor starts an arrow function. */
  private arrowAhead(): boolean {
    let cursor = this.pos + 1;
    for (;;) {
      const token = this.tokens[cursor];
      if (!token || token.type === "eof") return false;
      if (token.type === "ident") {
        cursor += 1;
        continue;
      }
      if (token.type === "punct" && token.value === ",") {
        cursor += 1;
        continue;
      }
      if (token.type === "punct" && token.value === ")") {
        const after = this.tokens[cursor + 1];
        return after?.type === "punct" && after.value === "=>";
      }
      return false;
    }
  }

  private parseArrowBody(): { expression: boolean; body: Expr | Stmt[] } {
    this.expectPunct("=>");
    if (this.isPunct("{")) {
      return { expression: false, body: this.parseBlock() };
    }
    return { expression: true, body: this.parseAssignment() };
  }

  private parsePrimary(): Expr {
    const token = this.peek();
    if (token.type === "number") {
      this.pos += 1;
      return { type: "Literal", value: token.number ?? 0 };
    }
    if (token.type === "string") {
      this.pos += 1;
      return { type: "Literal", value: token.value };
    }
    if (token.type === "ident") {
      if (token.value === "true" || token.value === "false") {
        this.pos += 1;
        return { type: "Literal", value: token.value === "true" };
      }
      if (token.value === "null") {
        this.pos += 1;
        return { type: "Literal", value: null };
      }
      if (token.value === "function") {
        this.pos += 1;
        let name: string | null = null;
        if (this.peek().type === "ident") name = this.next().value;
        const params = this.parseParams();
        const body = this.parseBlock();
        return { type: "FunctionExpression", name, params, body };
      }
      if (UNSUPPORTED_KEYWORDS.has(token.value)) {
        this.fail(`"${token.value}" is not supported in server formulas`);
      }
      this.pos += 1;
      if (this.matchPunct("=>")) {
        const { expression, body } = this.parseArrowBody();
        return {
          type: "ArrowFunctionExpression",
          params: [token.value],
          expression,
          body,
        };
      }
      return { type: "Identifier", name: token.value, line: token.line };
    }
    if (this.isPunct("(")) {
      if (this.arrowAhead()) {
        const params = this.parseParams();
        const { expression, body } = this.parseArrowBody();
        return { type: "ArrowFunctionExpression", params, expression, body };
      }
      this.pos += 1;
      const expr = this.parseExpression();
      this.expectPunct(")");
      return expr;
    }
    if (this.isPunct("[")) {
      this.pos += 1;
      const elements: Expr[] = [];
      while (!this.isPunct("]")) {
        if (this.isPunct("...")) this.fail("spread is not supported in formulas");
        if (this.matchPunct(",")) {
          // Array hole: [1, , 3] has undefined in the gap.
          elements.push({ type: "Literal", value: undefined });
          continue;
        }
        elements.push(this.parseAssignment());
        if (!this.matchPunct(",")) break;
      }
      this.expectPunct("]");
      return { type: "ArrayExpression", elements };
    }
    if (this.isPunct("{")) {
      this.pos += 1;
      const properties: Array<{ key: string; value: Expr }> = [];
      while (!this.isPunct("}")) {
        if (this.isPunct("...")) this.fail("spread is not supported in formulas");
        if (this.isPunct("[")) this.fail("computed keys are not supported in formulas");
        const keyToken = this.peek();
        let key: string;
        if (keyToken.type === "ident" || keyToken.type === "string") {
          this.pos += 1;
          key = keyToken.value;
        } else if (keyToken.type === "number") {
          this.pos += 1;
          key = keyToken.value;
        } else {
          this.fail("expected a property name");
        }
        if (this.matchPunct(":")) {
          properties.push({ key, value: this.parseAssignment() });
        } else if (keyToken.type === "ident") {
          properties.push({
            key,
            value: { type: "Identifier", name: key, line: keyToken.line },
          });
        } else {
          this.fail("expected \":\" after the property name");
        }
        if (!this.matchPunct(",")) break;
      }
      this.expectPunct("}");
      return { type: "ObjectExpression", properties };
    }
    if (token.type === "punct" && token.value === "...") {
      this.fail("spread is not supported in formulas");
    }
    const near = token.type === "eof" ? "the end" : `"${token.value}"`;
    this.fail(`unexpected ${near}`, token.line);
  }
}

/* -------------------------------------------------------------------------- */
/* Interpreter                                                                */
/* -------------------------------------------------------------------------- */

class FnValue {
  constructor(
    readonly name: string | null,
    readonly params: readonly string[],
    readonly body: Expr | readonly Stmt[],
    readonly isExpression: boolean,
    readonly closure: Scope,
  ) {}
}

type BuiltinInvoke = (args: Value[], interpreter: Interpreter) => Value;

class BuiltinValue {
  constructor(
    readonly name: string,
    readonly invoke: BuiltinInvoke,
  ) {}
}

type CallableValue = FnValue | BuiltinValue;

type PlainObject = { [key: string]: Value };

type Value =
  | number
  | string
  | boolean
  | null
  | undefined
  | Value[]
  | PlainObject
  | CallableValue;

type Cell = { value: Value; constant: boolean };

class Scope {
  private readonly cells = new Map<string, Cell>();

  constructor(private readonly parent: Scope | null) {}

  find(name: string): Cell | undefined {
    const own = this.cells.get(name);
    if (own) return own;
    return this.parent ? this.parent.find(name) : undefined;
  }

  declare(name: string, value: Value, constant: boolean): void {
    this.cells.set(name, { value, constant });
  }
}

class ReturnSignal {
  constructor(readonly value: Value) {}
}

class BreakSignal {}
class ContinueSignal {}

function isCallable(value: Value): value is CallableValue {
  return value instanceof FnValue || value instanceof BuiltinValue;
}

function isPlainObject(value: Value): value is PlainObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !isCallable(value)
  );
}

function hasOwn(object: PlainObject, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

const BLOCKED_PROPERTIES = new Set(["constructor", "__proto__", "prototype"]);

function dataLimitError(): CustomMetricError {
  return new CustomMetricError(
    "The formula created too much data and was stopped.",
  );
}

function truthy(value: Value): boolean {
  if (value === false || value === null || value === undefined) return false;
  if (typeof value === "number") return value !== 0 && !Number.isNaN(value);
  if (typeof value === "string") return value.length > 0;
  return true;
}

function toNumber(value: Value): number {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === null) return 0;
  if (value === undefined) return Number.NaN;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length === 0 ? 0 : Number(trimmed);
  }
  return Number.NaN;
}

function toDisplayString(value: Value, depth = 0): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (isCallable(value)) return "function";
  if (depth > 24) return "";
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        item === null || item === undefined ? "" : toDisplayString(item, depth + 1),
      )
      .join(",");
  }
  return "[object Object]";
}

function typeofValue(value: Value): string {
  if (value === null) return "object";
  if (value === undefined) return "undefined";
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "string";
  if (typeof value === "boolean") return "boolean";
  if (isCallable(value)) return "function";
  return "object";
}

function strictEqual(left: Value, right: Value): boolean {
  if (typeof left === "number" && typeof right === "number") {
    return left === right;
  }
  if (typeof left === "string" && typeof right === "string") {
    return left === right;
  }
  if (typeof left === "boolean" && typeof right === "boolean") {
    return left === right;
  }
  if (left === null || right === null || left === undefined || right === undefined) {
    return left === right;
  }
  // Arrays, objects, and functions compare by identity.
  return left === right;
}

function looseEqual(left: Value, right: Value): boolean {
  if (typeof left === typeof right) return strictEqual(left, right);
  if (
    (left === null && right === undefined) ||
    (left === undefined && right === null)
  ) {
    return true;
  }
  if (
    typeof left === "object" &&
    left !== null &&
    typeof right === "object" &&
    right !== null
  ) {
    return left === right;
  }
  if (
    typeof left === "number" ||
    typeof right === "number" ||
    typeof left === "boolean" ||
    typeof right === "boolean"
  ) {
    return toNumber(left) === toNumber(right);
  }
  return false;
}

/** Builds a safe string key from a computed member expression value. */
function keyToString(key: Value): string | null {
  if (typeof key === "string") return key;
  if (typeof key === "number") return String(key);
  if (typeof key === "boolean") return key ? "true" : "false";
  return null;
}

/** Clone host data into evaluator-owned values (null-prototype objects). */
function cloneValue(value: unknown, depth = 0): Value {
  if (value === null) return null;
  if (value === undefined) return undefined;
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (depth > 16) return null;
  if (Array.isArray(value)) {
    const out: Value[] = new Array<Value>(value.length);
    for (let index = 0; index < value.length; index += 1) {
      out[index] = cloneValue(value[index], depth + 1);
    }
    return out;
  }
  if (typeof value === "object") {
    const out: PlainObject = Object.create(null) as PlainObject;
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (BLOCKED_PROPERTIES.has(key)) continue;
      out[key] = cloneValue(item, depth + 1);
    }
    return out;
  }
  return null;
}

class Interpreter {
  private steps = 0;
  private depth = 0;

  tick(count = 1): void {
    this.steps += count;
    if (this.steps > MAX_STEPS) {
      throw new CustomMetricError("The formula took too long and was stopped.");
    }
  }

  run(program: readonly Stmt[], globals: Scope): Value {
    this.hoist(program, globals);
    try {
      for (const statement of program) {
        this.exec(statement, globals);
      }
    } catch (signal) {
      if (signal instanceof ReturnSignal) return signal.value;
      throw signal;
    }
    return undefined;
  }

  private hoist(statements: readonly Stmt[], scope: Scope): void {
    for (const statement of statements) {
      if (statement.type === "FunctionDeclaration") {
        scope.declare(
          statement.name,
          new FnValue(statement.name, statement.params, statement.body, false, scope),
          false,
        );
      }
    }
  }

  private runBlock(statements: readonly Stmt[], parent: Scope): void {
    const scope = new Scope(parent);
    this.hoist(statements, scope);
    for (const statement of statements) {
      this.exec(statement, scope);
    }
  }

  private exec(statement: Stmt, scope: Scope): void {
    this.tick();
    switch (statement.type) {
      case "EmptyStatement":
      case "FunctionDeclaration":
        return;
      case "ExpressionStatement":
        this.eval(statement.expression, scope);
        return;
      case "VariableDeclaration": {
        for (const declaration of statement.declarations) {
          const value =
            declaration.init === null
              ? undefined
              : this.eval(declaration.init, scope);
          scope.declare(declaration.id, value, statement.kind === "const");
        }
        return;
      }
      case "BlockStatement":
        this.runBlock(statement.body, scope);
        return;
      case "IfStatement": {
        const test = truthy(this.eval(statement.test, scope));
        if (test) {
          this.exec(statement.consequent, scope);
        } else if (statement.alternate) {
          this.exec(statement.alternate, scope);
        }
        return;
      }
      case "WhileStatement":
        for (;;) {
          this.tick();
          if (!truthy(this.eval(statement.test, scope))) return;
          try {
            this.exec(statement.body, scope);
          } catch (signal) {
            if (signal instanceof BreakSignal) return;
            if (!(signal instanceof ContinueSignal)) throw signal;
          }
        }
      case "DoWhileStatement":
        for (;;) {
          this.tick();
          try {
            this.exec(statement.body, scope);
          } catch (signal) {
            if (signal instanceof BreakSignal) return;
            if (!(signal instanceof ContinueSignal)) throw signal;
          }
          if (!truthy(this.eval(statement.test, scope))) return;
        }
      case "ForStatement": {
        const loopScope = new Scope(scope);
        if (statement.init) this.exec(statement.init, loopScope);
        for (;;) {
          this.tick();
          if (statement.test && !truthy(this.eval(statement.test, loopScope))) {
            return;
          }
          try {
            this.exec(statement.body, loopScope);
          } catch (signal) {
            if (signal instanceof BreakSignal) return;
            if (!(signal instanceof ContinueSignal)) throw signal;
          }
          if (statement.update) this.eval(statement.update, loopScope);
        }
      }
      case "ForOfStatement": {
        const iterable = this.eval(statement.iterable, scope);
        let items: readonly Value[];
        if (Array.isArray(iterable)) {
          items = iterable;
        } else if (typeof iterable === "string") {
          items = iterable.split("");
        } else {
          throw new CustomMetricError("That value cannot be looped over with for...of.");
        }
        for (const item of items) {
          this.tick();
          const iterationScope = new Scope(scope);
          iterationScope.declare(statement.name, item, statement.kind === "const");
          try {
            this.exec(statement.body, iterationScope);
          } catch (signal) {
            if (signal instanceof BreakSignal) return;
            if (!(signal instanceof ContinueSignal)) throw signal;
          }
        }
        return;
      }
      case "ReturnStatement":
        throw new ReturnSignal(
          statement.argument === null
            ? undefined
            : this.eval(statement.argument, scope),
        );
      case "BreakStatement":
        throw new BreakSignal();
      case "ContinueStatement":
        throw new ContinueSignal();
    }
  }

  private eval(node: Expr, scope: Scope): Value {
    this.tick();
    switch (node.type) {
      case "Literal":
        return node.value;
      case "Identifier": {
        const cell = scope.find(node.name);
        if (!cell) {
          throw new CustomMetricError(`${node.name} is not defined.`);
        }
        return cell.value;
      }
      case "ArrayExpression": {
        const out: Value[] = [];
        for (const element of node.elements) {
          out.push(this.eval(element, scope));
        }
        return out;
      }
      case "ObjectExpression": {
        const out: PlainObject = Object.create(null) as PlainObject;
        for (const property of node.properties) {
          if (BLOCKED_PROPERTIES.has(property.key)) {
            throw new CustomMetricError(
              `The property "${property.key}" is not available in formulas.`,
            );
          }
          out[property.key] = this.eval(property.value, scope);
        }
        return out;
      }
      case "UnaryExpression": {
        const argument = this.eval(node.argument, scope);
        switch (node.operator) {
          case "!":
            return !truthy(argument);
          case "-":
            return -toNumber(argument);
          case "+":
            return toNumber(argument);
          default:
            return typeofValue(argument);
        }
      }
      case "UpdateExpression": {
        const reference = this.reference(node.argument, scope, node.line);
        const next = toNumber(reference.get()) + (node.operator === "++" ? 1 : -1);
        reference.set(next);
        return node.prefix ? next : next - (node.operator === "++" ? 1 : -1);
      }
      case "BinaryExpression": {
        const left = this.eval(node.left, scope);
        const right = this.eval(node.right, scope);
        return this.binary(node.operator, left, right);
      }
      case "LogicalExpression": {
        const left = this.eval(node.left, scope);
        if (node.operator === "&&") {
          return truthy(left) ? this.eval(node.right, scope) : left;
        }
        if (node.operator === "||") {
          return truthy(left) ? left : this.eval(node.right, scope);
        }
        return left === null || left === undefined
          ? this.eval(node.right, scope)
          : left;
      }
      case "ConditionalExpression":
        return truthy(this.eval(node.test, scope))
          ? this.eval(node.consequent, scope)
          : this.eval(node.alternate, scope);
      case "AssignmentExpression": {
        const reference = this.reference(node.left, scope, node.line);
        if (node.operator === "=") {
          const value = this.eval(node.right, scope);
          reference.set(value);
          return value;
        }
        const current = reference.get();
        const base = node.operator.slice(0, -1);
        if (base === "&&" || base === "||" || base === "??") {
          const keep =
            base === "&&"
              ? !truthy(current)
              : base === "||"
                ? truthy(current)
                : current !== null && current !== undefined;
          if (keep) return current;
          const value = this.eval(node.right, scope);
          reference.set(value);
          return value;
        }
        const value = this.binary(base, current, this.eval(node.right, scope));
        reference.set(value);
        return value;
      }
      case "MemberExpression": {
        const object = this.eval(node.object, scope);
        const key = node.computed
          ? this.eval(node.property, scope)
          : (node.property as { name: string }).name;
        return this.getMember(object, key);
      }
      case "CallExpression": {
        const callee = this.eval(node.callee, scope);
        const args = node.arguments.map((argument) => this.eval(argument, scope));
        if (!isCallable(callee)) {
          throw new CustomMetricError(
            `${this.describeCallee(node.callee)} is not a function.`,
          );
        }
        return this.callValue(callee, args);
      }
      case "ArrowFunctionExpression":
        return new FnValue(
          null,
          node.params,
          node.body,
          node.expression,
          scope,
        );
      case "FunctionExpression": {
        if (!node.name) {
          return new FnValue(null, node.params, node.body, false, scope);
        }
        const own = new Scope(scope);
        const fn = new FnValue(node.name, node.params, node.body, false, own);
        own.declare(node.name, fn, true);
        return fn;
      }
    }
  }

  private describeCallee(node: Expr): string {
    if (node.type === "Identifier") return node.name;
    if (node.type === "MemberExpression" && !node.computed) {
      return `${this.describeCallee(node.object)}.${
        (node.property as { name: string }).name
      }`;
    }
    return "That value";
  }

  private reference(
    node: Expr,
    scope: Scope,
    line: number,
  ): { get: () => Value; set: (value: Value) => void } {
    if (node.type === "Identifier") {
      const cell = scope.find(node.name);
      if (!cell) {
        throw new CustomMetricError(`${node.name} is not defined.`);
      }
      return {
        get: () => cell.value,
        set: (value: Value) => {
          if (cell.constant) {
            throw new CustomMetricError("Assignment to constant variable.");
          }
          cell.value = value;
        },
      };
    }
    if (node.type === "MemberExpression") {
      const object = this.eval(node.object, scope);
      const key = node.computed
        ? this.eval(node.property, scope)
        : (node.property as { name: string }).name;
      return {
        get: () => this.getMember(object, key),
        set: (value: Value) => this.setMember(object, key, value),
      };
    }
    throw syntaxError(line, "the left side of an assignment must be a variable");
  }

  private binary(operator: string, left: Value, right: Value): Value {
    switch (operator) {
      case "+": {
        const objectLike =
          Array.isArray(left) ||
          Array.isArray(right) ||
          isPlainObject(left) ||
          isPlainObject(right) ||
          isCallable(left) ||
          isCallable(right);
        if (typeof left === "string" || typeof right === "string" || objectLike) {
          const joined = toDisplayString(left) + toDisplayString(right);
          if (joined.length > MAX_STRING_LENGTH) throw dataLimitError();
          return joined;
        }
        return toNumber(left) + toNumber(right);
      }
      case "-":
        return toNumber(left) - toNumber(right);
      case "*":
        return toNumber(left) * toNumber(right);
      case "/":
        return toNumber(left) / toNumber(right);
      case "%":
        return toNumber(left) % toNumber(right);
      case "**":
        return toNumber(left) ** toNumber(right);
      case "===":
        return strictEqual(left, right);
      case "!==":
        return !strictEqual(left, right);
      case "==":
        return looseEqual(left, right);
      case "!=":
        return !looseEqual(left, right);
      case "<":
      case "<=":
      case ">":
      case ">=": {
        let a: number | string;
        let b: number | string;
        if (typeof left === "string" && typeof right === "string") {
          a = left;
          b = right;
        } else {
          a = toNumber(left);
          b = toNumber(right);
        }
        if (operator === "<") return a < b;
        if (operator === "<=") return a <= b;
        if (operator === ">") return a > b;
        return a >= b;
      }
      default:
        throw new CustomMetricError("That operator is not supported in formulas.");
    }
  }

  callValue(callee: CallableValue, args: Value[]): Value {
    if (callee instanceof BuiltinValue) {
      this.tick();
      return callee.invoke(args, this);
    }
    this.tick();
    if (this.depth >= MAX_CALL_DEPTH) {
      throw new CustomMetricError("The formula called too many functions at once.");
    }
    this.depth += 1;
    try {
      const scope = new Scope(callee.closure);
      callee.params.forEach((param, index) => {
        scope.declare(param, args[index] ?? undefined, false);
      });
      if (callee.isExpression) {
        return this.eval(callee.body as Expr, scope);
      }
      try {
        for (const statement of callee.body as readonly Stmt[]) {
          this.exec(statement, scope);
        }
      } catch (signal) {
        if (signal instanceof ReturnSignal) return signal.value;
        throw signal;
      }
      return undefined;
    } finally {
      this.depth -= 1;
    }
  }

  private getMember(object: Value, key: Value): Value {
    const keyName = keyToString(key);
    if (keyName !== null && BLOCKED_PROPERTIES.has(keyName)) {
      throw new CustomMetricError(
        `The property "${keyName}" is not available in formulas.`,
      );
    }
    if (object === null || object === undefined) {
      throw new CustomMetricError(
        `Cannot read "${keyName ?? "?"}" of ${object === null ? "null" : "undefined"}.`,
      );
    }
    if (Array.isArray(object)) {
      return this.arrayMember(object, key, keyName);
    }
    if (typeof object === "string") {
      return this.stringMember(object, key, keyName);
    }
    if (typeof object === "number") {
      if (keyName === "toFixed") {
        return new BuiltinValue("toFixed", (args) => {
          const digits = Math.max(
            0,
            Math.min(20, Math.trunc(toNumber(args[0] ?? 0))),
          );
          return Number.isFinite(object) ? object.toFixed(digits) : String(object);
        });
      }
      if (keyName === "toString") {
        return new BuiltinValue("toString", () => String(object));
      }
      return undefined;
    }
    if (typeof object === "boolean") {
      if (keyName === "toString") {
        return new BuiltinValue("toString", () => String(object));
      }
      return undefined;
    }
    if (isCallable(object)) return undefined;
    if (keyName === null) return undefined;
    return hasOwn(object, keyName) ? object[keyName] : undefined;
  }

  private setMember(object: Value, key: Value, value: Value): void {
    const keyName = keyToString(key);
    if (keyName !== null && BLOCKED_PROPERTIES.has(keyName)) {
      throw new CustomMetricError(
        `The property "${keyName}" is not available in formulas.`,
      );
    }
    if (Array.isArray(object)) {
      if (typeof key === "number" && Number.isInteger(key) && key >= 0) {
        if (key >= MAX_ARRAY_LENGTH) throw dataLimitError();
        object[key] = value;
        return;
      }
      if (keyName !== null && /^\d+$/.test(keyName)) {
        const index = Number(keyName);
        if (index >= MAX_ARRAY_LENGTH) throw dataLimitError();
        object[index] = value;
        return;
      }
      throw new CustomMetricError("Cannot set that property on an array.");
    }
    if (isPlainObject(object)) {
      if (keyName === null) {
        throw new CustomMetricError("That property name cannot be used.");
      }
      object[keyName] = value;
      return;
    }
    if (object === null || object === undefined) {
      throw new CustomMetricError(
        `Cannot set "${keyName ?? "?"}" on ${object === null ? "null" : "undefined"}.`,
      );
    }
    throw new CustomMetricError("Cannot set properties on that value.");
  }

  private arrayMember(array: Value[], key: Value, keyName: string | null): Value {
    if (typeof key === "number") {
      if (Number.isInteger(key) && key >= 0 && key < array.length) {
        return array[key];
      }
      return undefined;
    }
    if (keyName === null) return undefined;
    if (keyName === "length") return array.length;
    if (/^\d+$/.test(keyName)) {
      const index = Number(keyName);
      return index < array.length ? array[index] : undefined;
    }
    return arrayMethod(array, keyName);
  }

  private stringMember(text: string, key: Value, keyName: string | null): Value {
    if (typeof key === "number") {
      return Number.isInteger(key) && key >= 0 && key < text.length
        ? text[key]
        : undefined;
    }
    if (keyName === null) return undefined;
    if (keyName === "length") return text.length;
    if (/^\d+$/.test(keyName)) {
      const index = Number(keyName);
      return index < text.length ? text[index] : undefined;
    }
    return stringMethod(text, keyName);
  }
}

/* -------------------------------------------------------------------------- */
/* Built-in methods                                                           */
/* -------------------------------------------------------------------------- */

type Callback = (args: Value[]) => Value;

function arrayMethod(array: Value[], name: string): Value {
  switch (name) {
    case "map":
      return new BuiltinValue("map", (args, interp) => {
        const callback = callbackFor(args[0], "map", interp);
        const out: Value[] = [];
        for (let index = 0; index < array.length; index += 1) {
          if (out.length >= MAX_ARRAY_LENGTH) throw dataLimitError();
          out.push(callback([array[index], index, array]));
        }
        return out;
      });
    case "filter":
      return new BuiltinValue("filter", (args, interp) => {
        const callback = callbackFor(args[0], "filter", interp);
        const out: Value[] = [];
        for (let index = 0; index < array.length; index += 1) {
          if (truthy(callback([array[index], index, array]))) {
            if (out.length >= MAX_ARRAY_LENGTH) throw dataLimitError();
            out.push(array[index]);
          }
        }
        return out;
      });
    case "forEach":
      return new BuiltinValue("forEach", (args, interp) => {
        const callback = callbackFor(args[0], "forEach", interp);
        for (let index = 0; index < array.length; index += 1) {
          callback([array[index], index, array]);
        }
        return undefined;
      });
    case "reduce":
      return new BuiltinValue("reduce", (args, interp) => {
        const callback = callbackFor(args[0], "reduce", interp);
        let start = 0;
        let accumulator: Value;
        if (args.length >= 2) {
          accumulator = args[1];
        } else {
          if (array.length === 0) {
            throw new CustomMetricError(
              "reduce needs an initial value on an empty array.",
            );
          }
          accumulator = array[0];
          start = 1;
        }
        for (let index = start; index < array.length; index += 1) {
          accumulator = callback([accumulator, array[index], index, array]);
        }
        return accumulator;
      });
    case "some":
      return new BuiltinValue("some", (args, interp) => {
        const callback = callbackFor(args[0], "some", interp);
        for (let index = 0; index < array.length; index += 1) {
          if (truthy(callback([array[index], index, array]))) return true;
        }
        return false;
      });
    case "every":
      return new BuiltinValue("every", (args, interp) => {
        const callback = callbackFor(args[0], "every", interp);
        for (let index = 0; index < array.length; index += 1) {
          if (!truthy(callback([array[index], index, array]))) return false;
        }
        return true;
      });
    case "find":
      return new BuiltinValue("find", (args, interp) => {
        const callback = callbackFor(args[0], "find", interp);
        for (let index = 0; index < array.length; index += 1) {
          if (truthy(callback([array[index], index, array]))) {
            return array[index];
          }
        }
        return undefined;
      });
    case "findIndex":
      return new BuiltinValue("findIndex", (args, interp) => {
        const callback = callbackFor(args[0], "findIndex", interp);
        for (let index = 0; index < array.length; index += 1) {
          if (truthy(callback([array[index], index, array]))) return index;
        }
        return -1;
      });
    case "includes":
      return new BuiltinValue("includes", (args) => {
        const target = args[0];
        const from = normalizeStart(args[1], array.length);
        for (let index = from; index < array.length; index += 1) {
          const item = array[index];
          if (strictEqual(item, target)) return true;
          if (
            typeof item === "number" &&
            typeof target === "number" &&
            Number.isNaN(item) &&
            Number.isNaN(target)
          ) {
            return true;
          }
        }
        return false;
      });
    case "indexOf":
      return new BuiltinValue("indexOf", (args) => {
        const target = args[0];
        const from = normalizeStart(args[1], array.length);
        for (let index = from; index < array.length; index += 1) {
          if (strictEqual(array[index], target)) return index;
        }
        return -1;
      });
    case "slice":
      return new BuiltinValue("slice", (args) => {
        const start = normalizeSliceIndex(args[0], array.length, 0);
        const end = normalizeSliceIndex(args[1], array.length, array.length);
        return end > start ? array.slice(start, end) : [];
      });
    case "concat":
      return new BuiltinValue("concat", (args) => {
        const out: Value[] = array.slice();
        for (const item of args) {
          if (Array.isArray(item)) {
            for (const entry of item) {
              if (out.length >= MAX_ARRAY_LENGTH) throw dataLimitError();
              out.push(entry);
            }
          } else {
            if (out.length >= MAX_ARRAY_LENGTH) throw dataLimitError();
            out.push(item);
          }
        }
        return out;
      });
    case "join":
      return new BuiltinValue("join", (args) => {
        const separator = args.length > 0 ? toDisplayString(args[0]) : ",";
        const joined = array
          .map((item) =>
            item === null || item === undefined ? "" : toDisplayString(item),
          )
          .join(separator);
        if (joined.length > MAX_STRING_LENGTH) throw dataLimitError();
        return joined;
      });
    case "push":
      return new BuiltinValue("push", (args) => {
        for (const item of args) {
          if (array.length >= MAX_ARRAY_LENGTH) throw dataLimitError();
          array.push(item);
        }
        return array.length;
      });
    case "pop":
      return new BuiltinValue("pop", () => array.pop());
    case "shift":
      return new BuiltinValue("shift", () => array.shift());
    case "unshift":
      return new BuiltinValue("unshift", (args) => {
        if (array.length + args.length > MAX_ARRAY_LENGTH) throw dataLimitError();
        array.unshift(...args);
        return array.length;
      });
    case "reverse":
      return new BuiltinValue("reverse", () => {
        array.reverse();
        return array;
      });
    case "sort":
      return new BuiltinValue("sort", (args, interp) => {
        const comparator = args[0];
        if (comparator === undefined) {
          array.sort((a, b) =>
            toDisplayString(a).localeCompare(toDisplayString(b), "en"),
          );
          return array;
        }
        const compare = callbackFor(comparator, "sort", interp);
        array.sort((a, b) => {
          const result = toNumber(compare([a, b]));
          return Number.isNaN(result) ? 0 : result;
        });
        return array;
      });
    case "flat": {
      return new BuiltinValue("flat", (args) => {
        const depthArg = args[0];
        const depth =
          depthArg === undefined ? 1 : Math.max(0, Math.trunc(toNumber(depthArg)));
        const out: Value[] = [];
        const visit = (items: readonly Value[], level: number) => {
          for (const item of items) {
            if (Array.isArray(item) && level > 0) {
              visit(item, level - 1);
            } else {
              if (out.length >= MAX_ARRAY_LENGTH) throw dataLimitError();
              out.push(item);
            }
          }
        };
        visit(array, Math.min(depth, 16));
        return out;
      });
    }
    case "at":
      return new BuiltinValue("at", (args) => {
        let index = Math.trunc(toNumber(args[0] ?? 0));
        if (Number.isNaN(index)) index = 0;
        if (index < 0) index += array.length;
        return index >= 0 && index < array.length ? array[index] : undefined;
      });
    case "fill":
      return new BuiltinValue("fill", (args) => {
        const value = args[0] ?? undefined;
        const start = normalizeSliceIndex(args[1], array.length, 0);
        const end = normalizeSliceIndex(args[2], array.length, array.length);
        for (let index = start; index < end; index += 1) array[index] = value;
        return array;
      });
    default:
      return undefined;
  }
}

function stringMethod(text: string, name: string): Value {
  switch (name) {
    case "charAt":
      return new BuiltinValue("charAt", (args) => {
        const index = Math.trunc(toNumber(args[0] ?? 0));
        return index >= 0 && index < text.length ? text[index]! : "";
      });
    case "at":
      return new BuiltinValue("at", (args) => {
        let index = Math.trunc(toNumber(args[0] ?? 0));
        if (Number.isNaN(index)) index = 0;
        if (index < 0) index += text.length;
        return index >= 0 && index < text.length ? text[index] : undefined;
      });
    case "slice":
      return new BuiltinValue("slice", (args) => {
        const start = normalizeSliceIndex(args[0], text.length, 0);
        const end = normalizeSliceIndex(args[1], text.length, text.length);
        return end > start ? text.slice(start, end) : "";
      });
    case "substring":
      return new BuiltinValue("substring", (args) => {
        const clamp = (value: Value, fallback: number) => {
          if (value === undefined) return fallback;
          return Math.max(0, Math.min(text.length, Math.trunc(toNumber(value)) || 0));
        };
        let start = clamp(args[0], 0);
        let end = clamp(args[1], text.length);
        if (start > end) [start, end] = [end, start];
        return text.slice(start, end);
      });
    case "toLowerCase":
      return new BuiltinValue("toLowerCase", () => text.toLowerCase());
    case "toUpperCase":
      return new BuiltinValue("toUpperCase", () => text.toUpperCase());
    case "trim":
      return new BuiltinValue("trim", () => text.trim());
    case "trimStart":
      return new BuiltinValue("trimStart", () => text.trimStart());
    case "trimEnd":
      return new BuiltinValue("trimEnd", () => text.trimEnd());
    case "startsWith":
      return new BuiltinValue("startsWith", (args) =>
        text.startsWith(toDisplayString(args[0] ?? "undefined")),
      );
    case "endsWith":
      return new BuiltinValue("endsWith", (args) =>
        text.endsWith(toDisplayString(args[0] ?? "undefined")),
      );
    case "includes":
      return new BuiltinValue("includes", (args) =>
        text.includes(toDisplayString(args[0] ?? "undefined"), toNumber(args[1]) || 0),
      );
    case "indexOf":
      return new BuiltinValue("indexOf", (args) =>
        text.indexOf(
          toDisplayString(args[0] ?? "undefined"),
          Math.max(0, Math.trunc(toNumber(args[1])) || 0),
        ),
      );
    case "lastIndexOf":
      return new BuiltinValue("lastIndexOf", (args) =>
        args[1] === undefined
          ? text.lastIndexOf(toDisplayString(args[0] ?? "undefined"))
          : text.lastIndexOf(
              toDisplayString(args[0] ?? "undefined"),
              Math.trunc(toNumber(args[1])) || 0,
            ),
      );
    case "split":
      return new BuiltinValue("split", (args) => {
        const separator = args[0];
        let parts: string[];
        if (separator === undefined) {
          parts = [text];
        } else {
          const sep = toDisplayString(separator);
          parts = sep.length === 0 ? text.split("") : text.split(sep);
        }
        if (typeof args[1] === "number") {
          parts = parts.slice(0, Math.max(0, Math.trunc(args[1])));
        }
        if (parts.length > MAX_ARRAY_LENGTH) throw dataLimitError();
        return parts as Value[];
      });
    case "replace":
      return new BuiltinValue("replace", (args) =>
        text.replace(
          toDisplayString(args[0] ?? "undefined"),
          toDisplayString(args[1] ?? "undefined"),
        ),
      );
    case "replaceAll":
      return new BuiltinValue("replaceAll", (args) => {
        const result = text.replaceAll(
          toDisplayString(args[0] ?? "undefined"),
          toDisplayString(args[1] ?? "undefined"),
        );
        if (result.length > MAX_STRING_LENGTH) throw dataLimitError();
        return result;
      });
    case "repeat":
      return new BuiltinValue("repeat", (args) => {
        const count = Math.max(0, Math.trunc(toNumber(args[0] ?? 0)) || 0);
        if (text.length * count > MAX_STRING_LENGTH) throw dataLimitError();
        return text.repeat(count);
      });
    case "padStart":
      return new BuiltinValue("padStart", (args) => {
        const target = Math.min(
          MAX_STRING_LENGTH,
          Math.max(0, Math.trunc(toNumber(args[0] ?? 0)) || 0),
        );
        return text.padStart(
          target,
          args[1] === undefined ? " " : toDisplayString(args[1]).slice(0, 1),
        );
      });
    case "padEnd":
      return new BuiltinValue("padEnd", (args) => {
        const target = Math.min(
          MAX_STRING_LENGTH,
          Math.max(0, Math.trunc(toNumber(args[0] ?? 0)) || 0),
        );
        return text.padEnd(
          target,
          args[1] === undefined ? " " : toDisplayString(args[1]).slice(0, 1),
        );
      });
    case "concat":
      return new BuiltinValue("concat", (args) => {
        const joined = text + args.map((item) => toDisplayString(item)).join("");
        if (joined.length > MAX_STRING_LENGTH) throw dataLimitError();
        return joined;
      });
    case "toString":
      return new BuiltinValue("toString", () => text);
    default:
      return undefined;
  }
}

function callbackFor(value: Value, method: string, interpreter: Interpreter): Callback {
  if (!isCallable(value)) {
    throw new CustomMetricError(`The ${method} callback must be a function.`);
  }
  return (args) => interpreter.callValue(value, args);
}

function normalizeStart(value: Value | undefined, length: number): number {
  if (value === undefined) return 0;
  let start = Math.trunc(toNumber(value));
  if (Number.isNaN(start)) start = 0;
  if (start < 0) start = Math.max(0, length + start);
  return Math.min(start, length);
}

function normalizeSliceIndex(
  value: Value | undefined,
  length: number,
  fallback: number,
): number {
  if (value === undefined) return fallback;
  let index = Math.trunc(toNumber(value));
  if (Number.isNaN(index)) index = 0;
  if (index < 0) index = Math.max(0, length + index);
  return Math.min(index, length);
}

/* -------------------------------------------------------------------------- */
/* Globals                                                                    */
/* -------------------------------------------------------------------------- */

function mathObject(): PlainObject {
  const object: PlainObject = Object.create(null) as PlainObject;
  const unary: Record<string, (value: number) => number> = {
    abs: Math.abs,
    ceil: Math.ceil,
    floor: Math.floor,
    round: Math.round,
    trunc: Math.trunc,
    sign: Math.sign,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    exp: Math.exp,
    log: Math.log,
    log2: Math.log2,
    log10: Math.log10,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
  };
  for (const [name, fn] of Object.entries(unary)) {
    object[name] = new BuiltinValue(`Math.${name}`, (args) =>
      fn(toNumber(args[0] ?? Number.NaN)),
    );
  }
  object.pow = new BuiltinValue("Math.pow", (args) =>
    Math.pow(toNumber(args[0] ?? Number.NaN), toNumber(args[1] ?? Number.NaN)),
  );
  object.atan2 = new BuiltinValue("Math.atan2", (args) =>
    Math.atan2(toNumber(args[0] ?? Number.NaN), toNumber(args[1] ?? Number.NaN)),
  );
  object.min = new BuiltinValue("Math.min", (args) => {
    if (args.length === 0) return Infinity;
    let result = Infinity;
    for (const arg of args) result = Math.min(result, toNumber(arg));
    return result;
  });
  object.max = new BuiltinValue("Math.max", (args) => {
    if (args.length === 0) return -Infinity;
    let result = -Infinity;
    for (const arg of args) result = Math.max(result, toNumber(arg));
    return result;
  });
  object.hypot = new BuiltinValue("Math.hypot", (args) =>
    Math.hypot(...args.map((arg) => toNumber(arg))),
  );
  object.PI = Math.PI;
  object.E = Math.E;
  object.LN2 = Math.LN2;
  object.LN10 = Math.LN10;
  object.SQRT2 = Math.SQRT2;
  return object;
}

function numberObject(): PlainObject {
  const object: PlainObject = Object.create(null) as PlainObject;
  object.isFinite = new BuiltinValue("Number.isFinite", (args) => {
    const value = args[0];
    return typeof value === "number" && Number.isFinite(value);
  });
  object.isInteger = new BuiltinValue("Number.isInteger", (args) => {
    const value = args[0];
    return typeof value === "number" && Number.isInteger(value);
  });
  object.isNaN = new BuiltinValue("Number.isNaN", (args) => {
    const value = args[0];
    return typeof value === "number" && Number.isNaN(value);
  });
  object.parseFloat = new BuiltinValue("Number.parseFloat", (args) =>
    Number.parseFloat(toDisplayString(args[0] ?? "undefined")),
  );
  object.parseInt = new BuiltinValue("Number.parseInt", (args) => {
    const text = toDisplayString(args[0] ?? "undefined");
    const radix = args[1] === undefined ? 10 : Math.trunc(toNumber(args[1]));
    return Number.parseInt(text, radix >= 2 && radix <= 36 ? radix : 10);
  });
  object.MAX_SAFE_INTEGER = Number.MAX_SAFE_INTEGER;
  object.MIN_SAFE_INTEGER = Number.MIN_SAFE_INTEGER;
  object.EPSILON = Number.EPSILON;
  return object;
}

/** Finite numbers from a list argument; skips nulls, gaps, and NaN. */
function numbersFrom(value: Value): number[] {
  if (!Array.isArray(value)) return [];
  const out: number[] = [];
  for (const item of value) {
    if (typeof item === "number" && Number.isFinite(item)) out.push(item);
  }
  return out;
}

function helperBuiltins(): Record<string, BuiltinValue> {
  return {
    mean: new BuiltinValue("mean", (args) => {
      const list = numbersFrom(args[0] ?? undefined);
      if (list.length === 0) return null;
      let total = 0;
      for (const item of list) total += item;
      return total / list.length;
    }),
    sum: new BuiltinValue("sum", (args) => {
      const list = numbersFrom(args[0] ?? undefined);
      let total = 0;
      for (const item of list) total += item;
      return total;
    }),
    min: new BuiltinValue("min", (args) => {
      const list = numbersFrom(args[0] ?? undefined);
      if (list.length === 0) return null;
      let best = list[0]!;
      for (const item of list) if (item < best) best = item;
      return best;
    }),
    max: new BuiltinValue("max", (args) => {
      const list = numbersFrom(args[0] ?? undefined);
      if (list.length === 0) return null;
      let best = list[0]!;
      for (const item of list) if (item > best) best = item;
      return best;
    }),
    round: new BuiltinValue("round", (args) => {
      const value = args[0];
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      const rawDigits = args[1];
      const digits =
        typeof rawDigits === "number" && Number.isFinite(rawDigits)
          ? Math.max(-10, Math.min(20, Math.trunc(rawDigits)))
          : 0;
      const factor = Math.pow(10, digits);
      return Math.round(value * factor) / factor;
    }),
    rollingMean: new BuiltinValue("rollingMean", (args) => {
      const values = args[0];
      if (!Array.isArray(values)) return [];
      if (values.length > MAX_ARRAY_LENGTH) throw dataLimitError();
      const windowArg = args[1];
      const size = Math.max(
        1,
        Math.floor(typeof windowArg === "number" ? windowArg : 5),
      );
      const ring: Array<number | null> = new Array<number | null>(size).fill(null);
      const out: Value[] = new Array<Value>(values.length);
      let total = 0;
      let count = 0;
      for (let index = 0; index < values.length; index += 1) {
        const slot = index % size;
        if (index >= size) {
          const removed = ring[slot];
          if (typeof removed === "number") {
            total -= removed;
            count -= 1;
          }
        }
        const value = values[index];
        if (typeof value === "number" && Number.isFinite(value)) {
          ring[slot] = value;
          total += value;
          count += 1;
        } else {
          ring[slot] = null;
        }
        out[index] = count > 0 ? total / count : null;
      }
      return out;
    }),
    isFinite: new BuiltinValue("isFinite", (args) => {
      const value = args[0];
      return typeof value === "number" && Number.isFinite(value);
    }),
    parseFloat: new BuiltinValue("parseFloat", (args) =>
      Number.parseFloat(toDisplayString(args[0] ?? "undefined")),
    ),
    parseInt: new BuiltinValue("parseInt", (args) => {
      const radix = args[1] === undefined ? 10 : Math.trunc(toNumber(args[1]));
      return Number.parseInt(
        toDisplayString(args[0] ?? "undefined"),
        radix >= 2 && radix <= 36 ? radix : 10,
      );
    }),
    String: new BuiltinValue("String", (args) => toDisplayString(args[0] ?? undefined)),
  };
}

function buildGlobals(
  fit: PlainObject,
  summary: PlainObject,
): Scope {
  const globals = new Scope(null);
  globals.declare("fit", fit, true);
  globals.declare("summary", summary, true);
  globals.declare("undefined", undefined, true);
  globals.declare("NaN", Number.NaN, true);
  globals.declare("Infinity", Number.POSITIVE_INFINITY, true);
  globals.declare("Math", mathObject(), true);
  globals.declare("Number", numberObject(), true);
  for (const [name, builtin] of Object.entries(helperBuiltins())) {
    globals.declare(name, builtin, true);
  }
  return globals;
}

/* -------------------------------------------------------------------------- */
/* Results                                                                    */
/* -------------------------------------------------------------------------- */

function normalizeResult(result: Value, times: Value): CustomMetricResult {
  if (typeof result === "number" && Number.isFinite(result)) {
    return { kind: "number", value: result };
  }
  if (!Array.isArray(result)) {
    throw new CustomMetricError(
      "The formula must return a number or an array of points.",
    );
  }
  const timeList = Array.isArray(times) ? times : null;
  const points: CustomMetricPoint[] = [];
  for (
    let index = 0;
    index < result.length && points.length < CUSTOM_METRIC_SERIES_MAX_POINTS;
    index += 1
  ) {
    const item = result[index];
    if (typeof item === "number" && Number.isFinite(item)) {
      const time = timeList ? timeList[index] : undefined;
      points.push({ x: typeof time === "number" ? time : index, y: item });
      continue;
    }
    if (isPlainObject(item)) {
      const x = hasOwn(item, "x") ? item.x : undefined;
      const y = hasOwn(item, "y") ? item.y : undefined;
      if (
        typeof x === "number" &&
        Number.isFinite(x) &&
        typeof y === "number" &&
        Number.isFinite(y)
      ) {
        points.push({ x, y });
      }
    }
  }
  if (points.length < 2) {
    throw new CustomMetricError(
      "A chart formula must return at least 2 points with numeric x and y.",
    );
  }
  return { kind: "series", points };
}

export type EvaluateCustomMetricInput = {
  code: string;
  fit: CustomMetricInput["fit"];
  summary: Record<string, unknown>;
};

/**
 * Parse and run one formula against chart-ready streams on the server.
 * Throws CustomMetricError with a short, safe message when the formula is
 * invalid, fails, returns an unusable value, or runs past its limits.
 */
export function evaluateCustomMetric(
  input: EvaluateCustomMetricInput,
): CustomMetricResult {
  const code = input.code;
  if (typeof code !== "string" || code.trim().length === 0) {
    throw new CustomMetricError("Add a formula before running.");
  }
  if (code.length > CUSTOM_METRIC_CODE_MAX) {
    throw new CustomMetricError(
      `The formula is too long. Keep it to ${CUSTOM_METRIC_CODE_MAX} characters or fewer.`,
    );
  }
  const cloneSource = (source: unknown): PlainObject => {
    const cloned = cloneValue(source);
    return isPlainObject(cloned) ? cloned : (Object.create(null) as PlainObject);
  };
  const fit = cloneSource(input.fit);
  const summary = cloneSource(input.summary);
  const globals = buildGlobals(fit, summary);

  let statements: Stmt[];
  try {
    statements = new Parser(tokenize(code)).parseProgram();
  } catch (error) {
    if (error instanceof CustomMetricError) throw error;
    throw new CustomMetricError("There is a syntax error in the formula.");
  }

  const interpreter = new Interpreter();
  let result: Value;
  try {
    result = interpreter.run(statements, globals);
  } catch (error) {
    if (error instanceof CustomMetricError) throw error;
    if (error instanceof RangeError) {
      throw new CustomMetricError("The formula is too deep and was stopped.");
    }
    throw new CustomMetricError("The formula failed.");
  }
  return normalizeResult(result, fit.time);
}
