import { type CallExpression, type Expression, type Node, type PrivateIdentifier, parse, type Super } from "acorn";
import { ancestor } from "acorn-walk";
import { Result } from "effect";

export interface ExecuteCodeCall {
  name: string | null;
  text: string;
}

const UNREADABLE_CODE: readonly ExecuteCodeCall[] = [{ name: null, text: "" }];

export function executeCodeCalls(code: string): readonly ExecuteCodeCall[] {
  return Result.getOrElse(
    Result.try(() => readCalls(code)),
    () => UNREADABLE_CODE,
  );
}

function readCalls(code: string): ExecuteCodeCall[] {
  const calls: { name: string | null; start: number; end: number }[] = [];
  const tree = parse(code, {
    ecmaVersion: "latest",
    sourceType: "module",
    allowReturnOutsideFunction: true,
    allowAwaitOutsideFunction: true,
  });
  ancestor(tree, {
    Identifier(node, _state, ancestors) {
      if (node.name !== "tools") return;
      const call = calledTool(node, ancestors);
      calls.push(call ?? { name: null, start: node.start, end: node.end });
    },
  });
  return calls
    .toSorted((left, right) => left.end - right.end)
    .map(({ name, start, end }) => ({ name, text: code.slice(start, end) }));
}

function calledTool(
  tools: Node,
  ancestors: readonly Node[],
): { name: string | null; start: number; end: number } | null {
  const [server, tool, call] = ancestors
    .toReversed()
    .filter((node) => node !== tools && node.type !== "ChainExpression");
  if (!isMember(server, tools) || !isMember(tool, server) || !isCall(call, tool)) return null;
  const serverName = propertyName(server.property, server.computed);
  const toolName = propertyName(tool.property, tool.computed);
  if (serverName === null || toolName === null) return null;
  const direct = `${serverName}.${toolName}`;
  return { name: direct === "openbot.tool_call" ? bridgedName(call) : direct, start: call.start, end: call.end };
}

function isMember(node: Node | undefined, object: Node): node is Extract<Expression, { type: "MemberExpression" }> {
  return node?.type === "MemberExpression" && "object" in node && node.object === object;
}

function isCall(node: Node | undefined, callee: Node): node is CallExpression {
  return node?.type === "CallExpression" && "callee" in node && node.callee === callee;
}

function propertyName(property: Expression | PrivateIdentifier | Super, computed: boolean): string | null {
  if (!computed) return property.type === "Identifier" ? property.name : null;
  return property.type === "Literal" && typeof property.value === "string" ? property.value : null;
}

function bridgedName(call: CallExpression): string | null {
  const [input] = call.arguments;
  if (input?.type !== "ObjectExpression") return null;
  for (const property of input.properties) {
    if (property.type !== "Property") return null;
    const key = property.key.type === "Literal" ? property.key.value : propertyName(property.key, property.computed);
    if (key !== "name") continue;
    const { value } = property;
    if (value.type !== "Literal" || typeof value.value !== "string") return null;
    return value.value.includes(".") ? value.value : `openbot.${value.value}`;
  }
  return null;
}
