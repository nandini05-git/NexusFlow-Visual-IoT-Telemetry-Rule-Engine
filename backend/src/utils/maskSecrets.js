/**
 * Security Redaction Utilities (SEC-03)
 * Masks embedded userinfo credentials (user:pass@) and query-string parameter
 * values (?token=...) in webhook URLs before logging, persisting audit records,
 * or returning API payloads.
 */

export const maskWebhookUrl = (rawTarget) => {
  if (rawTarget === undefined || rawTarget === null) return rawTarget;
  const str = String(rawTarget).trim();
  if (!str) return str;

  // Non-HTTP targets (e.g., phone numbers for SMS) should not be modified
  if (!/^https?:\/\//i.test(str)) {
    return str;
  }

  try {
    const parsed = new URL(str);
    const hasAuth = Boolean(parsed.username || parsed.password);
    const authPrefix = hasAuth ? '***:***@' : '';

    let maskedSearch = '';
    if (parsed.search && parsed.search.length > 1) {
      const pairs = [];
      for (const [key] of parsed.searchParams.entries()) {
        pairs.push(`${encodeURIComponent(key)}=***`);
      }
      maskedSearch = pairs.length > 0 ? `?${pairs.join('&')}` : '?***';
    }

    return `${parsed.protocol}//${authPrefix}${parsed.host}${parsed.pathname}${maskedSearch}${parsed.hash || ''}`;
  } catch {
    // Fallback regex masking for malformed HTTP-like strings
    return str
      .replace(/^(https?:\/\/)([^/@]+@)/i, '$1***:***@')
      .replace(/\?.*$/, '?***');
  }
};

export const maskGraphWebhookTargets = (graphDoc) => {
  if (!graphDoc || typeof graphDoc !== 'object') return graphDoc;
  const plain = typeof graphDoc.toObject === 'function' ? graphDoc.toObject() : { ...graphDoc };

  if (plain.graph && Array.isArray(plain.graph.nodes)) {
    plain.graph = {
      ...plain.graph,
      nodes: plain.graph.nodes.map((node) => {
        const actionType = String(node?.data?.actionType || '').toLowerCase();
        if (node?.type === 'actionTrigger' && actionType === 'webhook' && node?.data?.target) {
          return {
            ...node,
            data: {
              ...node.data,
              target: maskWebhookUrl(node.data.target),
            },
          };
        }
        return node;
      }),
    };
  }
  return plain;
};

/**
 * If an incoming graph update echoes back an already-masked webhook target without
 * changing it, preserve the existing unmasked target from the DB so background
 * rules keep executing without losing query tokens.
 */
export const mergePreservedWebhookTargets = (incomingGraph, existingGraph) => {
  if (!incomingGraph?.nodes || !existingGraph?.nodes) return incomingGraph;
  const existingMap = new Map(existingGraph.nodes.map((n) => [n.id, n]));

  return {
    ...incomingGraph,
    nodes: incomingGraph.nodes.map((node) => {
      const actionType = String(node?.data?.actionType || '').toLowerCase();
      if (node?.type !== 'actionTrigger' || actionType !== 'webhook' || !node?.data?.target) {
        return node;
      }
      const prev = existingMap.get(node.id);
      const prevTarget = prev?.data?.target;
      if (prevTarget && node.data.target === maskWebhookUrl(prevTarget)) {
        return {
          ...node,
          data: {
            ...node.data,
            target: prevTarget,
          },
        };
      }
      return node;
    }),
  };
};
