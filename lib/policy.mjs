// Offline evaluator, used only to check that the bundle anchored on chain matches the conformance suite.
// The Host remains the only policy enforcement point.
const LEVEL = { public: 1, internal: 2, confidential: 3 };

const operand = (o, ctx) => ('value' in o ? o.value : o.ref.split('.').reduce((v, k) => v?.[k], ctx));

export function test(cond, ctx) {
  if (cond.all) return cond.all.every((c) => test(c, ctx));
  if (cond.any) return cond.any.some((c) => test(c, ctx));
  if (cond.not) return !test(cond.not, ctx);
  const l = operand(cond.left, ctx);
  if (cond.op === 'exists') return l !== undefined && l !== null;
  const r = operand(cond.right, ctx);
  if (l === undefined || l === null || r === undefined || r === null) return false;
  switch (cond.op) {
    case 'eq': return l === r;
    case 'neq': return l !== r;
    case 'gt': return l > r;
    case 'gte': return l >= r;
    case 'lt': return l < r;
    case 'lte': return l <= r;
    case 'in': return r.includes(l);
    case 'notIn': return !r.includes(l);
    case 'contains': return l.includes(r);
    case 'notContains': return !l.includes(r);
    default: throw new Error(`unknown op ${cond.op}`);
  }
}

export function decide(bundle, { subject, resource, env, action }, disabled = []) {
  const { rbac } = bundle;
  const roles = [subject.role, ...(rbac.inherits[subject.role] ?? [])];
  const perms = [...rbac.basePermissions, ...roles.flatMap((r) => rbac.permissions[r] ?? [])];
  const rbacGranted = [`${resource.type}:${action}`, `${resource.type}:*`, '*:*'].some((p) => perms.includes(p));
  const res = { ...resource };
  if (res.sensitivity) res.sensitivityLevel = LEVEL[res.sensitivity];
  const ctx = { subject, resource: res, env, action };
  const matching = bundle.rules.filter((r) =>
    !disabled.includes(r.id) &&
    (!r.resources || r.resources.includes(resource.type)) &&
    (!r.actions || r.actions.includes(action)) &&
    test(r.when, ctx));
  const denyRules = matching.filter((r) => r.effect === 'deny').map((r) => r.id);
  const effect = rbacGranted && denyRules.length === 0 ? 'ALLOW' : 'DENY';
  return {
    effect, rbacGranted, denyRules,
    reasonCodes: [...(rbacGranted ? [] : ['rbac.no-permission']), ...denyRules],
    maskFields: effect === 'ALLOW'
      ? [...new Set(matching.filter((r) => r.effect === 'mask').flatMap((r) => r.maskFields))] : [],
  };
}
