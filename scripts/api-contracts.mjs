import fs from 'node:fs';
import ts from 'typescript';
import path from 'node:path';

export function resolveOpenApi(root, input) {
  const files = input
    ? [path.resolve(root, input)]
    : [path.resolve(root, '../server-code/swagger.json'), path.resolve(root, 'swagger.json')];
  const selected = files.find((file) => fs.existsSync(file));
  if (!selected)
    throw new Error(
      '找不到 OpenAPI 文件 ' +
        files.join(' 或 ') +
        '，请设置 OPENAPI_PATH 或传入 --openapi <文件>。'
    );
  return selected;
}

// 对请求的第二个实参取类型。对象方法、转换函数返回值、导入的 DTO 和内联对象都使用相同逻辑。
function describeType(checker, type, node) {
  if (
    !type ||
    [ts.TypeFlags.Unknown, ts.TypeFlags.Any, ts.TypeFlags.TypeParameter].includes(type.flags)
  )
    return null;
  type = checker.getNonNullableType(type);
  const array = checker.isArrayType(type);
  if (array) type = checker.getTypeArguments(type)[0];
  if (!type || type.isUnion()) return null;
  // Record<string, never> 表示显式空请求，其他字符串索引类型无法确定可用字段。
  const index = checker.getIndexTypeOfType(type, ts.IndexKind.String);
  if (index && index.flags !== ts.TypeFlags.Never) return null;
  if (type.flags !== ts.TypeFlags.Object && !type.isIntersection()) return null;
  const fields = {};
  for (const symbol of checker.getPropertiesOfType(type)) {
    const fieldType = checker.getTypeOfSymbolAtLocation(symbol, node);
    const valueType = checker.getNonNullableType(fieldType);
    const options = valueType.isUnion() ? valueType.types : [valueType];
    fields[symbol.getName()] = {
      type: checker.typeToString(fieldType),
      values: options.every((option) => option.isLiteral())
        ? options.map((option) => option.value)
        : null,
    };
  }
  return { array, fields };
}

function describeRequest(checker, type, body) {
  if (!type || type.flags === ts.TypeFlags.Undefined) return { fields: {}, array: false };
  if (!ts.isConditionalExpression(body)) return describeType(checker, type, body);
  const branches = [body.whenTrue, body.whenFalse].map((node) =>
    describeType(checker, checker.getTypeAtLocation(node), node)
  );
  if (branches.some((branch) => !branch || branch.array)) return null;
  const fields = {};
  for (const branch of branches) {
    for (const [name, field] of Object.entries(branch.fields)) {
      const previous = fields[name];
      fields[name] = previous
        ? {
            ...field,
            values:
              previous.values && field.values
                ? [...new Set([...previous.values, ...field.values])]
                : null,
          }
        : field;
    }
  }
  const optional = Object.keys(fields).filter((name) =>
    branches.some((branch) => !Object.hasOwn(branch.fields, name))
  );
  return { array: false, fields, optional };
}

function objectProperty(node, name) {
  if (!node || !ts.isObjectLiteralExpression(node)) return undefined;
  for (const prop of node.properties) {
    if (ts.isPropertyAssignment(prop) && prop.name.getText() === name) return prop.initializer;
  }
  return undefined;
}

// SSE 也用 POST，但通过 authenticatedFetch 发送 JSON 字符串，响应并非 JSON 信封。
function inspectStream(checker, url, init) {
  const method = objectProperty(init, 'method');
  if (!method || !ts.isStringLiteral(method) || method.text !== 'POST') return null;
  const declaration = checker.getSymbolAtLocation(url)?.valueDeclaration;
  const value = declaration?.initializer ?? url;
  const endpoint =
    ts.isBinaryExpression(value) && value.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
      ? value.right
      : value;
  const pathType = checker.getTypeAtLocation(endpoint);
  const body = objectProperty(init, 'body');
  const payload =
    body && ts.isCallExpression(body) && body.expression.getText() === 'JSON.stringify'
      ? body.arguments[0]
      : null;
  return {
    url: pathType.isStringLiteral() ? pathType.value : null,
    request: payload ? describeRequest(checker, checker.getTypeAtLocation(payload), payload) : null,
    response: null,
  };
}

// 在已知的薄包装器调用处读取具体实参，避免把内部的泛型转发重复计为未知 URL。
const wrappers = new Map([
  ['market.ts', ['postOnce']],
  ['watchlist.ts', ['postReadOnce', 'postMutation']],
  ['news.ts', ['post']],
  ['agent.ts', ['endpoint', 'postAgent']],
]);

export function inspectCalls(root, files) {
  const program = ts.createProgram(files, {
    baseUrl: root,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    skipLibCheck: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const calls = [];
  for (const file of files) {
    const source = program.getSourceFile(file);
    function visit(node) {
      if (ts.isCallExpression(node)) {
        const callee = node.expression;
        const direct =
          ts.isPropertyAccessExpression(callee) &&
          callee.name.text === 'post' &&
          ts.isIdentifier(callee.expression) &&
          callee.expression.text === 'apiClient';
        const local = wrappers.get(path.basename(file));
        const wrapper = ts.isIdentifier(callee) && local?.includes(callee.text);
        const [url, body] = node.arguments;
        const location = () => ({
          file: path.relative(root, file),
          line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
        });
        if (ts.isIdentifier(callee) && callee.text === 'authenticatedFetch' && url) {
          const stream = inspectStream(checker, url, body);
          if (stream) calls.push({ ...location(), ...stream });
        }
        if ((direct || wrapper) && url) {
          const pathType = checker.getTypeAtLocation(url);
          const endpoint = pathType.isStringLiteral() ? pathType.value : null;
          const factory = wrapper && callee.text === 'endpoint';
          // 仅忽略包装函数内部对自身或底层 API 的动态转发。同文件的其他动态调用仍要报告。
          const forwarding =
            local &&
            ts.findAncestor(
              node,
              (parent) =>
                ts.isFunctionDeclaration(parent) && parent.name && local.includes(parent.name.text)
            );
          if (endpoint || !forwarding) {
            const result = checker.getTypeAtLocation(node);
            const signature = factory ? result.getCallSignatures()[0] : null;
            const firstParameter = signature?.getParameters()[0];
            const bodyType = firstParameter
              ? checker.getTypeOfSymbolAtLocation(firstParameter, node)
              : body && checker.getTypeAtLocation(body);
            const response = checker.getAwaitedType(signature ? signature.getReturnType() : result);
            calls.push({
              ...location(),
              url: endpoint?.startsWith('/agent/') ? '/api' + endpoint : endpoint,
              request: describeRequest(checker, bodyType, body ?? node),
              response: describeType(checker, response, node),
            });
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  return calls;
}

function resolveSchema(doc, schema, seen = new Set()) {
  if (!schema || schema.oneOf || schema.anyOf) return null;
  if (schema.$ref) {
    if (seen.has(schema.$ref) || !schema.$ref.startsWith('#/')) return null;
    const value = schema.$ref
      .slice(2)
      .split('/')
      .reduce((obj, key) => obj?.[key], doc);
    return resolveSchema(doc, value, new Set([...seen, schema.$ref]));
  }
  if (!schema.allOf) return schema;
  const parts = schema.allOf.map((part) => resolveSchema(doc, part, seen));
  if (parts.includes(null)) return null;
  return {
    properties: Object.assign({}, ...parts.map((part) => part.properties), schema.properties),
    required: [...parts.flatMap((part) => part.required ?? []), ...(schema.required ?? [])],
  };
}

function responseSchema(doc, operation) {
  const success =
    operation.responses?.[200] ?? operation.responses?.[201] ?? operation.responses?.[202];
  const envelope = resolveSchema(doc, success?.content?.['application/json']?.schema);
  const data = resolveSchema(doc, envelope?.properties?.data ?? envelope);
  const array = data?.type === 'array';
  const shape = array ? resolveSchema(doc, data.items) : data;
  return shape?.properties ? { array, fields: shape.properties } : null;
}

function equivalentName(a, b) {
  return a.toLowerCase().replaceAll('_', '') === b.toLowerCase().replaceAll('_', '');
}

function compareResponse(doc, operation, response, report) {
  const schema = responseSchema(doc, operation);
  if (!schema || !response) return;
  if (schema.array !== response.array) {
    report('ERROR', 'RESP_ARRAY_MISMATCH', '响应数组与对象类型不一致');
    return;
  }
  for (const key of Object.keys(response.fields)) {
    if (Object.hasOwn(schema.fields, key)) continue;
    const similar = Object.keys(schema.fields).find((name) => equivalentName(key, name));
    if (similar)
      report('ERROR', 'RESP_NAMING_MISMATCH', '响应命名不一致，服务端字段为 ' + similar, key);
    else report('WARN', 'RESP_EXTRA_FIELD', '响应契约未声明此字段', key);
  }
  for (const key of Object.keys(schema.fields)) {
    if (!Object.hasOwn(response.fields, key))
      report('INFO', 'RESP_UNUSED_FIELD', '前端未声明此响应字段', key);
  }
}

// verified 仅代表已比对请求顶层字段名、必填项和可推断的枚举，响应差异单独记录。
export function compareCalls(calls, doc, deep = false) {
  const endpoints = Object.entries(doc.paths).filter(([, item]) => item.post);
  /** @type {Array<{ severity: string, type: string, url: string, message: string, file?: string, line?: number, field?: string }>} */
  const issues = [];
  const unchecked = [];
  const results = [];
  const urls = new Set();
  const matched = new Set();
  for (const { url, file, line, request, response } of calls) {
    const location = { url, file, line };
    const report = (severity, type, message, field = undefined) =>
      issues.push({ ...location, severity, type, message, field });
    const skip = (reason) => unchecked.push({ ...location, reason });
    if (!url) {
      skip('动态路径，无法静态判定');
      continue;
    }
    urls.add(url);
    const operation = doc.paths[url]?.post;
    if (!operation) {
      report('ERROR', 'DEAD_ENDPOINT', 'Swagger 缺少该 POST 路径');
      continue;
    }
    matched.add(url);
    if (deep) compareResponse(doc, operation, response, report);
    const body = resolveSchema(doc, operation.requestBody);
    const schema = resolveSchema(doc, body?.content?.['application/json']?.schema);
    if (!request || request.array) {
      skip('请求体类型无法静态展开');
      continue;
    }
    if (!schema?.properties || schema.additionalProperties) {
      if (!operation.requestBody && !Object.keys(request.fields).length) {
        results.push({ ...location, status: 'path-only' });
      } else {
        skip('Swagger 未给出可比对的请求字段');
      }
      continue;
    }
    const before = issues.length;
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(request.fields, key) || request.optional?.includes(key))
        report('ERROR', 'REQ_MISSING_REQUIRED', '请求缺少必填字段', key);
    }
    for (const [key, field] of Object.entries(request.fields)) {
      if (!Object.hasOwn(schema.properties, key)) {
        report('ERROR', 'REQ_EXTRA_FIELD', '请求含未声明的字段', key);
        continue;
      }
      const allowed = resolveSchema(doc, schema.properties[key])?.enum;
      if (allowed && field.values) {
        const extra = field.values.filter((value) => !allowed.includes(value));
        if (extra.length)
          report('ERROR', 'REQ_ENUM_MISMATCH', '枚举超出范围 ' + extra.join(', '), key);
      }
    }
    results.push({ ...location, status: before === issues.length ? 'verified' : 'mismatch' });
  }
  for (const [url] of endpoints) {
    if (!urls.has(url))
      issues.push({ url, severity: 'INFO', type: 'UNUSED_ENDPOINT', message: '未发现静态调用' });
  }
  return {
    summary: {
      frontend_endpoints: urls.size,
      call_sites: calls.length,
      swagger_endpoints: endpoints.length,
      matched: matched.size,
      verified: results.filter((row) => row.status === 'verified').length,
      path_only: results.filter((row) => row.status === 'path-only').length,
      unchecked: unchecked.length,
      errors: issues.filter((issue) => issue.severity === 'ERROR').length,
      warnings: issues.filter((issue) => issue.severity === 'WARN').length,
      info: issues.filter((issue) => issue.severity === 'INFO').length,
      total: issues.length,
    },
    results,
    issues,
    unchecked,
  };
}
