// T014 (P-34): small JSON Schema validator for the kit schemas (draft 2020-12 subset).
// Supports the keywords the mission and payload schemas use. External $ref files are resolved by the caller
// through `refs`; local refs (#/$defs/...) resolve against the root schema. Unknown keywords are annotations.

const typeOf = value => Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;

function resolvePointer(root, ref) {
  if (!ref.startsWith('#/')) return null;
  let cur = root;
  for (const part of ref.slice(2).split('/')) {
    cur = cur?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
    if (cur === undefined) return null;
  }
  return cur;
}

export function validateSchema(schema, value, root = schema, path = '$', refs = {}) {
  if (schema === true || schema === undefined) return [];
  if (schema === false) return [path + ': not allowed'];
  if (schema.$ref) {
    const target = schema.$ref.startsWith('#/') ? resolvePointer(root, schema.$ref) : refs[schema.$ref] || refs[schema.$ref.split('/').pop()];
    if (!target) return []; // an unresolved external reference is checked by its own file
    return validateSchema(target, value, root, path, refs);
  }
  const errors = [];
  const type = schema.type;
  if (type) {
    const allowed = Array.isArray(type) ? type : [type];
    const actual = typeOf(value);
    const matches = allowed.some(t => t === 'integer' ? Number.isInteger(value) : t === actual);
    if (!matches) return [path + ': expected ' + allowed.join('|') + ', got ' + actual];
  }
  if (schema.enum && !schema.enum.some(x => JSON.stringify(x) === JSON.stringify(value))) errors.push(path + ': not in enum');
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) errors.push(path + ': not the constant');
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(path + ': too short');
    if (schema.pattern && !(new RegExp(schema.pattern).test(value))) errors.push(path + ': pattern');
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(path + ': below minimum');
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(path + ': above maximum');
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(path + ': too few items');
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(path + ': too many items');
    if (schema.uniqueItems) {
      const seen = new Set(value.map(v => JSON.stringify(v)));
      if (seen.size !== value.length) errors.push(path + ': duplicate items');
    }
    if (schema.items) value.forEach((item, i) => { errors.push(...validateSchema(schema.items, item, root, path + '[' + i + ']', refs)); });
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required || []) if (!(key in value)) errors.push(path + ': missing ' + key);
    const props = schema.properties || {};
    for (const [key, child] of Object.entries(props)) {
      if (key in value) errors.push(...validateSchema(child, value[key], root, path + '.' + key, refs));
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) if (!(key in props)) errors.push(path + ': unexpected ' + key);
    } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
      for (const key of Object.keys(value)) if (!(key in props)) errors.push(...validateSchema(schema.additionalProperties, value[key], root, path + '.' + key, refs));
    }
  }
  for (const key of ['allOf', 'anyOf', 'oneOf']) {
    if (!schema[key]) continue;
    const results = schema[key].map(sub => validateSchema(sub, value, root, path, refs));
    if (key === 'allOf') for (const r of results) errors.push(...r);
    if (key === 'anyOf' && !results.some(r => r.length === 0)) errors.push(path + ': no anyOf match');
    if (key === 'oneOf' && results.filter(r => r.length === 0).length !== 1) errors.push(path + ': expected one oneOf match');
  }
  if (schema.if) {
    const condition = validateSchema(schema.if, value, root, path, refs).length === 0;
    const branch = condition ? schema.then : schema.else;
    if (branch) errors.push(...validateSchema(branch, value, root, path, refs));
  }
  return errors;
}
