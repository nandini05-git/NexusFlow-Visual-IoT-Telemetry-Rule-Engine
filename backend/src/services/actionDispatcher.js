import dns from 'dns';
import net from 'net';
import mongoose from 'mongoose';
import DeliveryLog from '../models/DeliveryLog.js';
import { getDemoLimits } from '../config/env.js';
import activityTracker from './activityTracker.js';
import { maskWebhookUrl } from '../utils/maskSecrets.js';

/**
 * Action Dispatcher Service
 * Handles outbound webhook dispatches with retries, exponential backoff,
 * SSRF protection, demo-mode host allow-listing, mock SMS deliveries, and DeliveryLog recording.
 */

/**
 * Checks whether an outbound webhook target is permitted in DEMO_MODE.
 * When DEMO_MODE=true, real outbound HTTP webhooks are blocked unless the target
 * hostname is explicitly listed in WEBHOOK_ALLOWED_HOSTS.
 */
export const isWebhookAllowedInDemo = (urlString, env = process.env) => {
  const { demoMode, webhookAllowedHosts } = getDemoLimits(env);
  if (!demoMode) {
    return { allowed: true };
  }

  try {
    const parsed = new URL(urlString);
    const hostname = parsed.hostname.toLowerCase().trim();

    if (webhookAllowedHosts.length === 0) {
      return {
        allowed: false,
        reason:
          'Demo Mode Security: Outbound webhooks are disabled in public demo mode unless explicitly listed in WEBHOOK_ALLOWED_HOSTS.',
      };
    }

    const isMatch = webhookAllowedHosts.some(
      (allowedHost) => hostname === allowedHost || hostname.endsWith(`.${allowedHost}`)
    );

    if (!isMatch) {
      return {
        allowed: false,
        reason: `Demo Mode Security: Outbound webhook target "${hostname}" is not in WEBHOOK_ALLOWED_HOSTS.`,
      };
    }

    return { allowed: true };
  } catch (err) {
    return { allowed: false, reason: `Invalid target URL: ${err.message}` };
  }
};

// Private / restricted IP CIDR and hostname check for SSRF prevention
export const isSafeUrl = (urlString) => {
  if (process.env.ALLOW_PRIVATE_WEBHOOKS === 'true') {
    return { safe: true };
  }

  try {
    const parsed = new URL(urlString);

    // Only allow HTTP and HTTPS
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        safe: false,
        reason: `Unsupported protocol "${parsed.protocol}". Only HTTP and HTTPS are permitted.`,
      };
    }

    const hostname = parsed.hostname.toLowerCase().trim();

    // Block localhost, zero addresses, and standard loopbacks
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '0.0.0.0' ||
      hostname === '[::1]' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return {
        safe: false,
        reason: `SSRF Blocked: Hostname "${hostname}" points to a local or internal host.`,
      };
    }

    // Check for IPv4 private & restricted ranges
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const ipMatch = hostname.match(ipv4Regex);

    if (ipMatch) {
      const octet1 = parseInt(ipMatch[1], 10);
      const octet2 = parseInt(ipMatch[2], 10);

      // 127.0.0.0/8 (Loopback)
      if (octet1 === 127) {
        return {
          safe: false,
          reason: 'SSRF Blocked: Loopback IP range (127.0.0.0/8) is restricted.',
        };
      }
      // 10.0.0.0/8 (Private RFC 1918)
      if (octet1 === 10) {
        return {
          safe: false,
          reason: 'SSRF Blocked: Private Class A IP range (10.0.0.0/8) is restricted.',
        };
      }
      // 172.16.0.0/12 (Private RFC 1918)
      if (octet1 === 172 && octet2 >= 16 && octet2 <= 31) {
        return {
          safe: false,
          reason: 'SSRF Blocked: Private Class B IP range (172.16.0.0/12) is restricted.',
        };
      }
      // 192.168.0.0/16 (Private RFC 1918)
      if (octet1 === 192 && octet2 === 168) {
        return {
          safe: false,
          reason: 'SSRF Blocked: Private Class C IP range (192.168.0.0/16) is restricted.',
        };
      }
      // 169.254.0.0/16 (Link-local / Cloud metadata service e.g. AWS 169.254.169.254)
      if (octet1 === 169 && octet2 === 254) {
        return {
          safe: false,
          reason: 'SSRF Blocked: Cloud metadata IP range (169.254.0.0/16) is restricted.',
        };
      }
      // 0.0.0.0/8
      if (octet1 === 0) {
        return {
          safe: false,
          reason: 'SSRF Blocked: Current network address range (0.0.0.0/8) is restricted.',
        };
      }
    }

    // Check IPv6 link-local and unique local ranges
    if (
      hostname.startsWith('fe80:') ||
      hostname.startsWith('fc00:') ||
      hostname.startsWith('fd00:')
    ) {
      return {
        safe: false,
        reason: 'SSRF Blocked: IPv6 private / link-local address is restricted.',
      };
    }

    return { safe: true };
  } catch (err) {
    return { safe: false, reason: `Invalid target URL: ${err.message}` };
  }
};

/**
 * Validates a resolved IPv4 or IPv6 literal against loopback, private RFC 1918,
 * link-local, metadata, and IPv4-mapped IPv6 restrictions (SEC-02).
 */
export const isSafeIpAddress = (rawIp) => {
  if (!rawIp || typeof rawIp !== 'string') {
    return { safe: false, reason: 'SSRF Blocked: Empty or invalid IP address.' };
  }

  let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }

  const checkIpv4 = (v4) => {
    const m = v4.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return { safe: false, reason: `SSRF Blocked: Invalid IPv4 address "${v4}".` };
    const o1 = parseInt(m[1], 10);
    const o2 = parseInt(m[2], 10);

    if (o1 === 127) {
      return { safe: false, reason: 'SSRF Blocked: Loopback IP range (127.0.0.0/8) is restricted.' };
    }
    if (o1 === 10) {
      return {
        safe: false,
        reason: 'SSRF Blocked: Private Class A IP range (10.0.0.0/8) is restricted.',
      };
    }
    if (o1 === 172 && o2 >= 16 && o2 <= 31) {
      return {
        safe: false,
        reason: 'SSRF Blocked: Private Class B IP range (172.16.0.0/12) is restricted.',
      };
    }
    if (o1 === 192 && o2 === 168) {
      return {
        safe: false,
        reason: 'SSRF Blocked: Private Class C IP range (192.168.0.0/16) is restricted.',
      };
    }
    if (o1 === 169 && o2 === 254) {
      return {
        safe: false,
        reason: 'SSRF Blocked: Cloud metadata IP range (169.254.0.0/16) is restricted.',
      };
    }
    if (o1 === 0) {
      return {
        safe: false,
        reason: 'SSRF Blocked: Current network address range (0.0.0.0/8) is restricted.',
      };
    }
    return { safe: true };
  };

  if (net.isIPv4(ip)) {
    return checkIpv4(ip);
  }

  if (net.isIPv6(ip)) {
    // Handle dotted-quad IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1)
    const mappedDotted = ip.match(/^(?:0+:)*:+ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (mappedDotted) {
      return checkIpv4(mappedDotted[1]);
    }
    // Handle hex IPv4-mapped IPv6 (e.g., ::ffff:7f00:1 or ::ffff:a9fe:a9fe)
    const mappedHex = ip.match(/^(?:0+:)*:+ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return checkIpv4(v4);
    }

    // Expand compressed IPv6 to inspect leading hextet & all-zeros loopback/unspecified
    const [headRaw, tailRaw] = ip.split('::');
    const headParts = headRaw ? headRaw.split(':').filter(Boolean) : [];
    const tailParts = tailRaw !== undefined ? tailRaw.split(':').filter(Boolean) : [];
    let fullGroups = headParts;
    if (tailRaw !== undefined) {
      const missing = Math.max(0, 8 - (headParts.length + tailParts.length));
      fullGroups = [...headParts, ...Array(missing).fill('0'), ...tailParts];
    }
    const nums = fullGroups.map((g) => parseInt(g || '0', 16));

    const isUnspecified = nums.length === 8 && nums.every((n) => n === 0);
    const isLoopback =
      nums.length === 8 && nums.slice(0, 7).every((n) => n === 0) && nums[7] === 1;
    if (isUnspecified || isLoopback) {
      return {
        safe: false,
        reason: 'SSRF Blocked: IPv6 loopback (::1) or unspecified (::) address is restricted.',
      };
    }

    const first = nums[0] || 0;
    // fe80::/10 link-local
    if ((first & 0xffc0) === 0xfe80) {
      return {
        safe: false,
        reason: 'SSRF Blocked: IPv6 link-local address (fe80::/10) is restricted.',
      };
    }
    // fc00::/7 unique local address (fc00:: - fdff::)
    if ((first & 0xfe00) === 0xfc00) {
      return {
        safe: false,
        reason: 'SSRF Blocked: IPv6 private unique-local address (fc00::/7) is restricted.',
      };
    }

    return { safe: true };
  }

  return { safe: false, reason: `SSRF Blocked: Unrecognized IP format "${rawIp}".` };
};

/**
 * Resolves the target URL hostname via DNS at dispatch time and validates every
 * returned IPv4/IPv6 address against private, loopback, link-local, and metadata
 * ranges unless ALLOW_PRIVATE_WEBHOOKS=true.
 */
export const resolveAndValidateUrl = async (
  urlString,
  { dnsLookup = dns.promises.lookup } = {}
) => {
  if (process.env.ALLOW_PRIVATE_WEBHOOKS === 'true') {
    return { safe: true, resolvedAddresses: [] };
  }

  const staticCheck = isSafeUrl(urlString);
  if (!staticCheck.safe) {
    return staticCheck;
  }

  const parsed = new URL(urlString);
  const hostname = parsed.hostname.toLowerCase().trim().replace(/^\[|\]$/g, '');

  if (net.isIP(hostname) !== 0) {
    const ipCheck = isSafeIpAddress(hostname);
    return ipCheck.safe ? { safe: true, resolvedAddresses: [hostname] } : ipCheck;
  }

  let records;
  try {
    records = await dnsLookup(hostname, { all: true });
  } catch (dnsErr) {
    return {
      safe: false,
      reason: `SSRF Blocked: Failed to resolve hostname "${hostname}" (${dnsErr.message}).`,
    };
  }

  const normalized = Array.isArray(records) ? records : records ? [records] : [];
  if (normalized.length === 0) {
    return {
      safe: false,
      reason: `SSRF Blocked: Hostname "${hostname}" resolved to zero addresses.`,
    };
  }

  const resolvedAddresses = [];
  for (const rec of normalized) {
    const addr = typeof rec === 'string' ? rec : rec?.address;
    const ipCheck = isSafeIpAddress(addr);
    if (!ipCheck.safe) {
      return {
        safe: false,
        reason: `SSRF Blocked: Hostname "${hostname}" resolved to restricted address "${addr}".`,
      };
    }
    resolvedAddresses.push(addr);
  }

  return { safe: true, resolvedAddresses };
};

/**
 * Executes an HTTP POST webhook with retries, exponential backoff, manual redirect
 * re-validation, and per-hop DNS resolution checks (SEC-02).
 */
export const dispatchWebhookWithRetries = async (
  target,
  payload,
  maxAttempts = 3,
  timeoutMs = 5000,
  options = {}
) => {
  const { dnsLookup = dns.promises.lookup, maxRedirects = 3 } = options;
  let attempt = 0;
  let lastError = null;
  let lastResponse = null;

  while (attempt < maxAttempts) {
    attempt++;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let currentUrl = target;
      let response = null;
      let redirectHops = 0;

      while (true) {
        response = await fetch(currentUrl, {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'NexusFlow-IoT-RuleEngine/1.0',
            'X-NexusFlow-Delivery-Attempt': String(attempt),
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location) {
            clearTimeout(timeoutId);
            return {
              success: false,
              blocked: true,
              attempts: attempt,
              responseStatus: response.status,
              responseBody: '',
              error: 'SSRF Blocked (Redirect): Redirect response missing Location header.',
            };
          }

          if (redirectHops >= maxRedirects) {
            clearTimeout(timeoutId);
            return {
              success: false,
              blocked: true,
              attempts: attempt,
              responseStatus: response.status,
              responseBody: '',
              error: `SSRF Blocked (Redirect): Exceeded maximum ${maxRedirects} redirects.`,
            };
          }

          let nextUrl;
          try {
            nextUrl = new URL(location, currentUrl).toString();
          } catch {
            clearTimeout(timeoutId);
            return {
              success: false,
              blocked: true,
              attempts: attempt,
              responseStatus: response.status,
              responseBody: '',
              error: 'SSRF Blocked (Redirect): Invalid redirect Location URL.',
            };
          }

          // Re-validate redirect target via static URL rules, demo allow-list, and DNS resolution
          const redirectCheck = await resolveAndValidateUrl(nextUrl, { dnsLookup });
          if (!redirectCheck.safe) {
            clearTimeout(timeoutId);
            return {
              success: false,
              blocked: true,
              attempts: attempt,
              responseStatus: response.status,
              responseBody: '',
              error: `SSRF Blocked (Redirect): ${redirectCheck.reason}`,
            };
          }

          const demoRedirectCheck = isWebhookAllowedInDemo(nextUrl);
          if (!demoRedirectCheck.allowed) {
            clearTimeout(timeoutId);
            return {
              success: false,
              blocked: true,
              attempts: attempt,
              responseStatus: response.status,
              responseBody: '',
              error: `Demo Mode Security (Redirect): ${demoRedirectCheck.reason}`,
            };
          }

          redirectHops++;
          currentUrl = nextUrl;
          continue;
        }

        break;
      }

      clearTimeout(timeoutId);

      const status = response.status;
      let bodyText = '';
      try {
        bodyText = await response.text();
      } catch {
        bodyText = '[Unreadable Response Body]';
      }

      if (response.ok) {
        return {
          success: true,
          attempts: attempt,
          responseStatus: status,
          responseBody: bodyText.slice(0, 500),
          error: null,
        };
      }

      // Non-2xx response: record and retry if 5xx server error
      lastResponse = { status, bodyText: bodyText.slice(0, 500) };
      lastError = new Error(`HTTP Error ${status}: ${bodyText.slice(0, 100)}`);

      if (status < 500 && status !== 429) {
        // 4xx client errors (e.g. 400, 404, 401) should not be retried
        break;
      }
    } catch (err) {
      clearTimeout(timeoutId);
      const isAbort = err.name === 'AbortError';
      lastError = isAbort ? new Error(`Webhook request timed out after ${timeoutMs}ms`) : err;
    }

    // Exponential backoff before next attempt: 100ms, 200ms...
    if (attempt < maxAttempts) {
      const backoffMs = Math.min(1000, 100 * Math.pow(2, attempt - 1));
      await new Promise((res) => setTimeout(res, backoffMs));
    }
  }

  return {
    success: false,
    attempts: attempt,
    responseStatus: lastResponse ? lastResponse.status : null,
    responseBody: lastResponse ? lastResponse.bodyText : '',
    error: lastError ? lastError.message : 'Unknown webhook delivery failure',
  };
};

/**
 * Dispatches a simulated SMS alert.
 * Validates target phone number format and returns simulated provider SID.
 */
export const dispatchMockSms = async (target, _payload) => {
  const phoneRegex = /^[+]?[\d\s\-().]{7,20}$/;
  const cleanPhone = (target || '').trim();

  if (!phoneRegex.test(cleanPhone)) {
    return {
      success: false,
      attempts: 1,
      responseStatus: 400,
      responseBody: 'Invalid recipient phone number format',
      error: `Invalid phone number "${target}". Must be valid E.164 or international format.`,
    };
  }

  // Simulate realistic network delay (20ms)
  await new Promise((res) => setTimeout(res, 20));

  const sid = `SM_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  return {
    success: true,
    attempts: 1,
    responseStatus: 200,
    responseBody: JSON.stringify({
      sid,
      recipient: cleanPhone,
      status: 'delivered',
      provider: 'NexusFlow-Mock-SMS',
    }),
    error: null,
  };
};

/**
 * Central action dispatch entry point.
 * Dispatches the action, records delivery logs, and protects against SSRF.
 */
export const dispatchAction = async ({
  graphId = null,
  ownerId,
  nodeId,
  ruleName = 'NexusFlow Rule',
  actionType = 'webhook',
  target,
  reading = {},
  message = '',
  dnsLookup = dns.promises.lookup,
}) => {
  const startTime = Date.now();
  const normalizedType = actionType === 'sms_alert' ? 'sms' : actionType;
  const maskedTarget = normalizedType === 'webhook' ? maskWebhookUrl(target) : target;

  const payload = {
    event: 'rule_triggered',
    ruleName,
    nodeId,
    message,
    reading,
    dispatchedAt: new Date().toISOString(),
  };

  // SSRF (Static + DNS) & Demo Allow-List Check for Webhooks
  if (normalizedType === 'webhook') {
    const staticCheck = isSafeUrl(target);
    const demoCheck = staticCheck.safe ? isWebhookAllowedInDemo(target) : { allowed: true };
    let blockReason = !staticCheck.safe
      ? staticCheck.reason
      : !demoCheck.allowed
        ? demoCheck.reason
        : null;

    if (!blockReason) {
      const dnsCheck = await resolveAndValidateUrl(target, { dnsLookup });
      if (!dnsCheck.safe) {
        blockReason = dnsCheck.reason;
      }
    }

    if (blockReason) {
      const safeError = target ? String(blockReason).replaceAll(String(target), maskedTarget) : blockReason;
      const executionTimeMs = Date.now() - startTime;
      let logDoc = null;
      if (mongoose.connection && mongoose.connection.readyState === 1) {
        try {
          logDoc = await DeliveryLog.create({
            graphId,
            owner: ownerId,
            nodeId,
            ruleName,
            actionType: normalizedType,
            target: maskedTarget,
            payload,
            status: 'blocked',
            attempts: 0,
            error: safeError,
            executionTimeMs,
            completedAt: new Date(),
          });
          if (ownerId) {
            activityTracker.recordDelivery(graphId, ownerId, logDoc);
          }
        } catch (dbErr) {
          console.warn('[DeliveryLog Save Notice]:', dbErr.message);
        }
      }

      return {
        success: false,
        status: 'blocked',
        target: maskedTarget,
        error: safeError,
        logId: logDoc?._id || null,
      };
    }
  }

  // Execute Delivery
  let deliveryResult;
  if (normalizedType === 'webhook') {
    deliveryResult = await dispatchWebhookWithRetries(target, payload, 3, 5000, { dnsLookup });
  } else if (normalizedType === 'sms') {
    deliveryResult = await dispatchMockSms(target, payload);
  } else {
    // Custom / log
    deliveryResult = {
      success: true,
      attempts: 1,
      responseStatus: 200,
      responseBody: `Executed custom action ${normalizedType}`,
      error: null,
    };
  }

  const executionTimeMs = Date.now() - startTime;
  const finalStatus = deliveryResult.blocked
    ? 'blocked'
    : deliveryResult.success
      ? 'success'
      : 'failed';
  const safeDeliveryError =
    deliveryResult.error && target
      ? String(deliveryResult.error).replaceAll(String(target), maskedTarget)
      : deliveryResult.error;

  // Persist DeliveryLog (with masked webhook target) if database connection is active
  let savedLog = null;
  if (mongoose.connection && mongoose.connection.readyState === 1) {
    try {
      savedLog = await DeliveryLog.create({
        graphId,
        owner: ownerId,
        nodeId,
        ruleName,
        actionType: normalizedType,
        target: maskedTarget,
        payload,
        status: finalStatus,
        attempts: deliveryResult.attempts,
        responseStatus: deliveryResult.responseStatus,
        responseBody: deliveryResult.responseBody,
        error: safeDeliveryError,
        executionTimeMs,
        completedAt: new Date(),
      });
      if (ownerId) {
        activityTracker.recordDelivery(graphId, ownerId, savedLog);
      }
    } catch (err) {
      console.warn('[DeliveryLog Save Warning]:', err.message);
    }
  }

  return {
    ...deliveryResult,
    target: maskedTarget,
    error: safeDeliveryError,
    status: finalStatus,
    executionTimeMs,
    logId: savedLog?._id || null,
  };
};

/**
 * On-demand Action Test runner for /api/actions/test
 */
export const testAction = async ({
  actionType,
  target,
  payload = {},
  dnsLookup = dns.promises.lookup,
}) => {
  const startTime = Date.now();
  const normalizedType = actionType === 'sms_alert' ? 'sms' : actionType;
  const maskedTarget = normalizedType === 'webhook' ? maskWebhookUrl(target) : target;

  if (normalizedType === 'webhook') {
    const staticCheck = isSafeUrl(target);
    if (!staticCheck.safe) {
      return {
        success: false,
        status: 'blocked',
        target: maskedTarget,
        error: target ? String(staticCheck.reason).replaceAll(String(target), maskedTarget) : staticCheck.reason,
        executionTimeMs: Date.now() - startTime,
      };
    }

    const demoCheck = isWebhookAllowedInDemo(target);
    if (!demoCheck.allowed) {
      return {
        success: false,
        status: 'blocked',
        target: maskedTarget,
        error: target ? String(demoCheck.reason).replaceAll(String(target), maskedTarget) : demoCheck.reason,
        executionTimeMs: Date.now() - startTime,
      };
    }

    const dnsCheck = await resolveAndValidateUrl(target, { dnsLookup });
    if (!dnsCheck.safe) {
      return {
        success: false,
        status: 'blocked',
        target: maskedTarget,
        error: target ? String(dnsCheck.reason).replaceAll(String(target), maskedTarget) : dnsCheck.reason,
        executionTimeMs: Date.now() - startTime,
      };
    }

    const testPayload = {
      event: 'test_action_dispatch',
      test: true,
      ...payload,
      timestamp: new Date().toISOString(),
    };

    const result = await dispatchWebhookWithRetries(target, testPayload, 3, 5000, { dnsLookup });
    return {
      ...result,
      target: maskedTarget,
      error:
        result.error && target
          ? String(result.error).replaceAll(String(target), maskedTarget)
          : result.error,
      status: result.blocked ? 'blocked' : result.success ? 'success' : 'failed',
      executionTimeMs: Date.now() - startTime,
    };
  }

  if (normalizedType === 'sms') {
    const result = await dispatchMockSms(target, payload);
    return {
      ...result,
      target: maskedTarget,
      status: result.success ? 'success' : 'failed',
      executionTimeMs: Date.now() - startTime,
    };
  }

  return {
    success: true,
    status: 'success',
    target: maskedTarget,
    attempts: 1,
    responseStatus: 200,
    responseBody: 'Action type acknowledged',
    executionTimeMs: Date.now() - startTime,
  };
};

export default {
  isSafeUrl,
  isSafeIpAddress,
  resolveAndValidateUrl,
  isWebhookAllowedInDemo,
  dispatchWebhookWithRetries,
  dispatchMockSms,
  dispatchAction,
  testAction,
  maskWebhookUrl,
};
