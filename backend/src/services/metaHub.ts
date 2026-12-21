import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { ClientLicense } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { graphGetAll, graphRequest, graphVersion, normalizeAdAccountId } from '../lib/graph';
import { decryptConfig, encryptConfig } from '../lib/secrets';
import {
  fieldMappingsFromQuestions,
  parseFieldData,
  resolveEmail,
  resolveName,
  resolvePhone,
  type LeadFieldMappings,
} from '../lib/leadFields';
import { getHubRawConfig } from './oklivaHub';

export const WAVE1_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_metadata',
  'pages_messaging',
  'instagram_basic',
  'instagram_manage_messages',
  'leads_retrieval',
  'ads_read',
  'business_management',
];

export const WAVE2_EXTRA_SCOPES = ['ads_management'];

const PAGE_SUBSCRIBED_FIELDS = 'leadgen,messages,messaging_postbacks,message_reactions';
const IG_SUBSCRIBED_FIELDS = 'messages,messaging_postbacks,message_reactions';

type StoredMetaTokens = {
  userAccessToken?: string;
  pageAccessToken?: string;
  pageTokens?: Record<string, string>;
  whatsappAccessToken?: string;
};

type SanitizedPageAsset = {
  id: string;
  name: string;
  igAccountId: string | null;
  igUsername: string | null;
};

type SanitizedAdAccountAsset = {
  id: string;
  accountId: string;
  name: string;
  currency: string | null;
  status: number | null;
  businessId?: string | null;
  businessName?: string | null;
};

type SanitizedPixelAsset = {
  id: string;
  name: string;
  adAccountId: string | null;
  businessId?: string | null;
  businessName?: string | null;
};

type AvailableAssets = {
  pages: SanitizedPageAsset[];
  adAccounts: SanitizedAdAccountAsset[];
  pixels: SanitizedPixelAsset[];
};

type MetaHubStatePayload = {
  scope: 'okliva_meta_hub_oauth';
  licenseId: string;
  returnUrl: string;
  includeAdsManagement?: boolean;
};

type EnrichedLead = {
  leadgenId: string;
  formId: string | null;
  pageId: string | null;
  name: string;
  phone: string;
  email: string | null;
  campaignId: string | null;
  campaignName: string | null;
  adsetId: string | null;
  adsetName: string | null;
  adId: string | null;
  adName: string | null;
  platform: string | null;
  isOrganic: boolean;
  createdTime: string | null;
  rawFieldData: unknown;
};

function httpError(message: string, statusCode: number) {
  const err = new Error(message) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
}

function sha256Hex(value: string) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function maybeHashSha256(value: string | null | undefined, normalizer: (s: string) => string): string | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^[a-f0-9]{64}$/i.test(raw)) return raw.toLowerCase();
  const normalized = normalizer(raw);
  return normalized ? sha256Hex(normalized) : null;
}

function normalizePhoneForCapi(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) return `9${digits}`;
  if (digits.startsWith('5') && digits.length === 10) return `90${digits}`;
  return digits;
}

function sanitizeHttpUrl(candidate: string | null | undefined, fallback: string): string {
  const raw = String(candidate || '').trim().replace(/\/+$/, '');
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return raw;
    }
  } catch {
    // fallback below
  }
  return fallback;
}

function decryptTokens(raw: unknown): StoredMetaTokens {
  if (!raw) return {};
  try {
    return decryptConfig(raw) as StoredMetaTokens;
  } catch {
    return {};
  }
}

function readAvailableAssets(raw: unknown): AvailableAssets {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  return {
    pages: Array.isArray(obj.pages) ? obj.pages : [],
    adAccounts: Array.isArray(obj.adAccounts) ? obj.adAccounts : [],
    pixels: Array.isArray(obj.pixels) ? obj.pixels : [],
  };
}

function buildHubOAuthRedirectUri(metaHubPublicUrl: string) {
  return `${metaHubPublicUrl.replace(/\/+$/, '')}/api/v1/meta/oauth/callback`;
}

export function signMetaHubState(payload: {
  licenseId: string;
  returnUrl: string;
  includeAdsManagement?: boolean;
}) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw httpError('JWT_SECRET tanımlı değil', 500);
  const data: MetaHubStatePayload = {
    scope: 'okliva_meta_hub_oauth',
    licenseId: payload.licenseId,
    returnUrl: payload.returnUrl,
    includeAdsManagement: Boolean(payload.includeAdsManagement),
  };
  return jwt.sign(data, secret, { expiresIn: '15m' });
}

export function verifyMetaHubState(token: string): MetaHubStatePayload | null {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  try {
    const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
    if (
      decoded.scope !== 'okliva_meta_hub_oauth' ||
      typeof decoded.licenseId !== 'string' ||
      typeof decoded.returnUrl !== 'string'
    ) {
      return null;
    }
    return {
      scope: 'okliva_meta_hub_oauth',
      licenseId: decoded.licenseId,
      returnUrl: decoded.returnUrl,
      includeAdsManagement: Boolean(decoded.includeAdsManagement),
    };
  } catch {
    return null;
  }
}

async function subscribePageAndIg(params: {
  pageId: string;
  pageAccessToken: string;
  igAccountId?: string | null;
}) {
  const result: {
    page: { ok: boolean; fields: string; error?: string };
    instagram?: { ok: boolean; fields: string; error?: string };
  } = {
    page: { ok: false, fields: PAGE_SUBSCRIBED_FIELDS },
  };

  try {
    await graphRequest({
      path: `${encodeURIComponent(params.pageId)}/subscribed_apps`,
      method: 'POST',
      accessToken: params.pageAccessToken,
      params: { subscribed_fields: PAGE_SUBSCRIBED_FIELDS },
    });
    result.page.ok = true;
  } catch (err) {
    result.page.error = err instanceof Error ? err.message : String(err);
  }

  if (params.igAccountId) {
    result.instagram = { ok: false, fields: IG_SUBSCRIBED_FIELDS };
    try {
      await graphRequest({
        path: `${encodeURIComponent(params.igAccountId)}/subscribed_apps`,
        method: 'POST',
        accessToken: params.pageAccessToken,
        params: { subscribed_fields: IG_SUBSCRIBED_FIELDS },
      });
      result.instagram.ok = true;
    } catch (err) {
      result.instagram.error = err instanceof Error ? err.message : String(err);
    }
  }

  return result;
}

export async function startMetaHubOAuth(
  license: ClientLicense,
  opts: { returnUrl?: string; includeAdsManagement?: boolean } = {}
) {
  const cfg = await getHubRawConfig();
  if (!cfg.metaAppId || !cfg.metaAppSecret) {
    throw httpError(
      'Okliva Merkezi Meta Hub henüz yapılandırılmadı (Meta App ID / App Secret eksik). Okliva Panel → Lisanslar → Merkezi Ayarlar ekranından girin.',
      503
    );
  }

  const returnUrl = sanitizeHttpUrl(
    opts.returnUrl || license.lastInstanceUrl || license.instanceUrl,
    cfg.metaHubPublicUrl
  );
  const scopes = opts.includeAdsManagement ? [...WAVE1_SCOPES, ...WAVE2_EXTRA_SCOPES] : [...WAVE1_SCOPES];
  const state = signMetaHubState({
    licenseId: license.id,
    returnUrl,
    includeAdsManagement: opts.includeAdsManagement,
  });
  const redirectUri = buildHubOAuthRedirectUri(cfg.metaHubPublicUrl);
  const params = new URLSearchParams({
    client_id: cfg.metaAppId,
    redirect_uri: redirectUri,
    state,
    response_type: 'code',
    auth_type: 'rerequest',
    scope: scopes.join(','),
  });

  return {
    oauthUrl: `https://www.facebook.com/${graphVersion()}/dialog/oauth?${params.toString()}`,
    redirectUri,
    returnUrl,
    scopes,
    state,
    embeddedSignup: {
      configured: Boolean(cfg.metaAppId && cfg.metaAppSecret && cfg.metaEmbeddedSignupConfigId),
      appId: cfg.metaAppId,
      configId: cfg.metaEmbeddedSignupConfigId || null,
      graphVersion: graphVersion(),
      state,
    },
  };
}

async function discoverDatasetsForAdAccounts(
  adAccounts: SanitizedAdAccountAsset[],
  userAccessToken: string,
  focusAdAccountId?: string | null
): Promise<SanitizedPixelAsset[]> {
  const sanitizedPixels: SanitizedPixelAsset[] = [];
  const seenKey = new Set<string>();
  const pushUnique = (px: SanitizedPixelAsset) => {
    const key = `${px.id}:${px.adAccountId || ''}:${px.businessId || ''}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    sanitizedPixels.push(px);
  };

  // Prioritize focused ad account if given, then up to 30 ad accounts in parallel batches of 5
  const normalizedFocus = focusAdAccountId ? `act_${normalizeAdAccountId(focusAdAccountId)}` : null;
  const orderedAccounts = normalizedFocus
    ? [
        ...adAccounts.filter((a) => a.id === normalizedFocus),
        ...adAccounts.filter((a) => a.id !== normalizedFocus),
      ].slice(0, 30)
    : adAccounts.slice(0, 30);

  if (normalizedFocus && !orderedAccounts.some((a) => a.id === normalizedFocus)) {
    orderedAccounts.unshift({
      id: normalizedFocus,
      accountId: normalizeAdAccountId(normalizedFocus),
      name: normalizedFocus,
      currency: null,
      status: null,
    });
  }

  for (let i = 0; i < orderedAccounts.length; i += 5) {
    const batch = orderedAccounts.slice(i, i + 5);
    const results = await Promise.all(
      batch.map(async (acc) => {
        const pxList = await graphGetAll<{ id: string; name?: string }>({
          path: `${acc.id}/adspixels`,
          accessToken: userAccessToken,
          params: { fields: 'id,name', limit: 50 },
        }).catch(() => []);
        return { acc, pxList };
      })
    );
    for (const { acc, pxList } of results) {
      for (const px of pxList) {
        pushUnique({
          id: String(px.id),
          name: String(px.name || px.id),
          adAccountId: acc.id,
          businessId: acc.businessId || null,
          businessName: acc.businessName || null,
        });
      }
    }
  }

  // Also pull Business Portfolio owned/client datasets (catches datasets not yet linked to ad account)
  const businesses = await graphGetAll<{
    id: string;
    name?: string;
    owned_pixels?: { data?: Array<{ id: string; name?: string }> };
    client_pixels?: { data?: Array<{ id: string; name?: string }> };
  }>({
    path: 'me/businesses',
    accessToken: userAccessToken,
    params: { fields: 'id,name,owned_pixels{id,name},client_pixels{id,name}', limit: 50 },
  }).catch(() => []);

  for (const biz of businesses) {
    const bizId = String(biz.id);
    const bizName = String(biz.name || bizId);
    const allBizPixels = [
      ...(Array.isArray(biz.owned_pixels?.data) ? biz.owned_pixels!.data! : []),
      ...(Array.isArray(biz.client_pixels?.data) ? biz.client_pixels!.data! : []),
    ];
    for (const px of allBizPixels) {
      const pxId = String(px.id);
      if (sanitizedPixels.some((existing) => existing.id === pxId && existing.adAccountId)) {
        continue;
      }
      pushUnique({
        id: pxId,
        name: String(px.name || pxId),
        adAccountId: null,
        businessId: bizId,
        businessName: bizName,
      });
    }
  }

  return sanitizedPixels;
}

export async function completeMetaHubOAuthCallback(code: string, stateToken: string) {
  const cfg = await getHubRawConfig();
  const state = verifyMetaHubState(stateToken);
  if (!state) {
    return {
      ok: false,
      returnUrl: cfg.metaHubPublicUrl,
      status: 'error',
      message: 'OAuth doğrulama anahtarı geçersiz veya süresi dolmuş.',
    };
  }

  const license = await prisma.clientLicense.findUnique({
    where: { id: state.licenseId },
    include: { metaConnection: true },
  });
  if (!license || license.status.toUpperCase() !== 'ACTIVE') {
    return {
      ok: false,
      returnUrl: state.returnUrl,
      status: 'error',
      message: 'Lisans bulunamadı veya aktif değil.',
    };
  }

  if (!cfg.metaAppId || !cfg.metaAppSecret) {
    return {
      ok: false,
      returnUrl: state.returnUrl,
      status: 'error',
      message: 'Okliva Merkezi Meta App bilgileri eksik.',
    };
  }

  try {
    const redirectUri = buildHubOAuthRedirectUri(cfg.metaHubPublicUrl);
    const shortTokenResp = await graphRequest<{ access_token: string; expires_in?: number }>({
      path: 'oauth/access_token',
      params: {
        client_id: cfg.metaAppId,
        client_secret: cfg.metaAppSecret,
        redirect_uri: redirectUri,
        code,
      },
    });

    let userAccessToken = shortTokenResp.access_token;
    let expiresIn = Number(shortTokenResp.expires_in || 0);
    try {
      const longTokenResp = await graphRequest<{ access_token: string; expires_in?: number }>({
        path: 'oauth/access_token',
        params: {
          grant_type: 'fb_exchange_token',
          client_id: cfg.metaAppId,
          client_secret: cfg.metaAppSecret,
          fb_exchange_token: shortTokenResp.access_token,
        },
      });
      if (longTokenResp.access_token) {
        userAccessToken = longTokenResp.access_token;
        expiresIn = Number(longTokenResp.expires_in || expiresIn);
      }
    } catch {
      // keep short token if long-lived exchange fails
    }

    const [meResp, permsResp, pagesRaw, adAccountsRaw] = await Promise.all([
      graphRequest<{ id?: string; name?: string }>({
        path: 'me',
        accessToken: userAccessToken,
        params: { fields: 'id,name' },
      }).catch(() => ({ id: undefined, name: undefined })),
      graphRequest<{ data?: Array<{ permission: string; status: string }> }>({
        path: 'me/permissions',
        accessToken: userAccessToken,
      }).catch(() => ({ data: [] })),
      graphGetAll<{
        id: string;
        name?: string;
        access_token?: string;
        instagram_business_account?: { id?: string; username?: string } | null;
      }>({
        path: 'me/accounts',
        accessToken: userAccessToken,
        params: { fields: 'id,name,access_token,tasks,instagram_business_account{id,username}', limit: 100 },
      }).catch(() => []),
      graphGetAll<{
        id: string;
        account_id?: string;
        name?: string;
        account_status?: number;
        currency?: string;
        business?: { id?: string; name?: string } | null;
      }>({
        path: 'me/adaccounts',
        accessToken: userAccessToken,
        params: { fields: 'id,account_id,name,account_status,currency,business{id,name}', limit: 100 },
      }).catch(() => []),
    ]);

    const grantedScopes = Array.isArray(permsResp?.data)
      ? permsResp.data.filter((p) => p.status === 'granted').map((p) => String(p.permission))
      : [];

    const pageTokens: Record<string, string> = {};
    const sanitizedPages: SanitizedPageAsset[] = pagesRaw.map((page) => {
      if (page.access_token) pageTokens[String(page.id)] = String(page.access_token);
      return {
        id: String(page.id),
        name: String(page.name || page.id),
        igAccountId: page.instagram_business_account?.id ? String(page.instagram_business_account.id) : null,
        igUsername: page.instagram_business_account?.username ? String(page.instagram_business_account.username) : null,
      };
    });

    const sanitizedAdAccounts: SanitizedAdAccountAsset[] = adAccountsRaw.map((acc) => {
      const normalizedId = normalizeAdAccountId(acc.account_id || acc.id);
      return {
        id: `act_${normalizedId}`,
        accountId: normalizedId,
        name: String(acc.name || `act_${normalizedId}`),
        currency: acc.currency ? String(acc.currency) : null,
        status: typeof acc.account_status === 'number' ? acc.account_status : null,
        businessId: acc.business?.id ? String(acc.business.id) : null,
        businessName: acc.business?.name ? String(acc.business.name) : null,
      };
    });

    const sanitizedPixels = await discoverDatasetsForAdAccounts(sanitizedAdAccounts, userAccessToken);

    const existing = license.metaConnection;
    const prevTokens = decryptTokens(existing?.tokensEnc);
    const mergedPageTokens = { ...(prevTokens.pageTokens || {}), ...pageTokens };

    const selectedPage =
      sanitizedPages.find((p) => p.id === existing?.pageId) || sanitizedPages[0] || null;
    const selectedAdAccount =
      sanitizedAdAccounts.find((a) => a.id === existing?.adAccountId || a.accountId === existing?.adAccountId) ||
      sanitizedAdAccounts[0] ||
      null;
    const selectedPixel =
      sanitizedPixels.find((px) => px.id === existing?.pixelId) ||
      sanitizedPixels.find((px) => px.adAccountId === selectedAdAccount?.id) ||
      sanitizedPixels[0] ||
      null;

    const selectedPageToken = selectedPage ? mergedPageTokens[selectedPage.id] || prevTokens.pageAccessToken : undefined;
    const prevSubs =
      existing?.subscriptions && typeof existing.subscriptions === 'object'
        ? (existing.subscriptions as Record<string, any>)
        : {};
    let subscriptions: Record<string, any> = { ...prevSubs };

    const needsSelection = sanitizedPages.length > 1 || sanitizedAdAccounts.length > 1;
    if (selectedPage && selectedPageToken && sanitizedPages.length === 1) {
      const subRes = await subscribePageAndIg({
        pageId: selectedPage.id,
        pageAccessToken: selectedPageToken,
        igAccountId: selectedPage.igAccountId,
      });
      subscriptions = { ...subscriptions, ...subRes };
    }

    const tokenPayload: StoredMetaTokens = {
      ...prevTokens,
      userAccessToken,
      pageTokens: mergedPageTokens,
      pageAccessToken: selectedPageToken || prevTokens.pageAccessToken,
    };

    const nextStatus = needsSelection ? 'PENDING_SELECTION' : 'CONNECTED';
    const tokenExpiresAt =
      expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

    await prisma.clientMetaConnection.upsert({
      where: { licenseId: license.id },
      create: {
        licenseId: license.id,
        status: nextStatus,
        metaUserId: meResp?.id ? String(meResp.id) : null,
        metaUserName: meResp?.name ? String(meResp.name) : null,
        pageId: selectedPage?.id || null,
        pageName: selectedPage?.name || null,
        igAccountId: selectedPage?.igAccountId || null,
        igUsername: selectedPage?.igUsername || null,
        adAccountId: selectedAdAccount?.id || null,
        adAccountName: selectedAdAccount?.name || null,
        pixelId: selectedPixel?.id || null,
        pixelName: selectedPixel?.name || null,
        scopes: grantedScopes,
        tokensEnc: encryptConfig(tokenPayload),
        availableAssets: {
          pages: sanitizedPages,
          adAccounts: sanitizedAdAccounts,
          pixels: sanitizedPixels,
        },
        subscriptions,
        tokenExpiresAt,
        lastError: null,
      },
      update: {
        status: nextStatus,
        metaUserId: meResp?.id ? String(meResp.id) : existing?.metaUserId || null,
        metaUserName: meResp?.name ? String(meResp.name) : existing?.metaUserName || null,
        pageId: selectedPage?.id || null,
        pageName: selectedPage?.name || null,
        igAccountId: selectedPage?.igAccountId || null,
        igUsername: selectedPage?.igUsername || null,
        adAccountId: selectedAdAccount?.id || null,
        adAccountName: selectedAdAccount?.name || null,
        pixelId: selectedPixel?.id || null,
        pixelName: selectedPixel?.name || null,
        scopes: grantedScopes,
        tokensEnc: encryptConfig(tokenPayload),
        availableAssets: {
          pages: sanitizedPages,
          adAccounts: sanitizedAdAccounts,
          pixels: sanitizedPixels,
        },
        subscriptions,
        tokenExpiresAt,
        lastError: null,
      },
    });

    return {
      ok: true,
      returnUrl: state.returnUrl,
      status: needsSelection ? 'select_assets' : 'connected',
      message: needsSelection
        ? `${sanitizedPages.length} sayfa ve ${sanitizedAdAccounts.length} reklam hesabı bulundu. Lütfen aktif varlıkları seçin.`
        : `${sanitizedPages.length} sayfa, ${sanitizedAdAccounts.length} reklam hesabı ve ${sanitizedPixels.length} pixel bağlandı.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.clientMetaConnection
      .upsert({
        where: { licenseId: license.id },
        create: { licenseId: license.id, status: 'ERROR', lastError: message },
        update: { status: 'ERROR', lastError: message },
      })
      .catch(() => {});
    return {
      ok: false,
      returnUrl: state.returnUrl,
      status: 'error',
      message,
    };
  }
}

export async function fetchMetaHubDatasets(license: ClientLicense, adAccountId?: string | null) {
  const existing = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!existing) throw httpError('Önce Meta ile Bağlan adımını tamamlayın.', 404);

  const tokens = decryptTokens(existing.tokensEnc);
  const accessToken = tokens.userAccessToken || tokens.pageAccessToken;
  if (!accessToken) throw httpError('Meta erişim tokenı bulunamadı.', 400);

  const assets = readAvailableAssets(existing.availableAssets);
  const targetAdId = adAccountId ? `act_${normalizeAdAccountId(adAccountId)}` : existing.adAccountId;

  const pixels = await discoverDatasetsForAdAccounts(assets.adAccounts, accessToken, targetAdId);
  await prisma.clientMetaConnection.update({
    where: { licenseId: license.id },
    data: {
      availableAssets: {
        ...assets,
        pixels,
      },
    },
  });

  const matchingForAccount = targetAdId
    ? pixels.filter((p) => p.adAccountId === targetAdId)
    : pixels;

  return {
    adAccountId: targetAdId || null,
    matchingDatasets: matchingForAccount,
    allDatasets: pixels,
  };
}

export async function createMetaHubDataset(
  license: ClientLicense,
  input: { adAccountId?: string | null; name?: string } = {}
) {
  const existing = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!existing) throw httpError('Önce Meta ile Bağlan adımını tamamlayın.', 404);

  const tokens = decryptTokens(existing.tokensEnc);
  const accessToken = tokens.userAccessToken;
  if (!accessToken) throw httpError('Meta kullanıcı erişim tokenı bulunamadı.', 400);

  const targetAdId = input.adAccountId
    ? `act_${normalizeAdAccountId(input.adAccountId)}`
    : existing.adAccountId;
  if (!targetAdId) {
    throw httpError('Veri seti oluşturmak için önce bir Meta Reklam Hesabı seçin.', 400);
  }

  const datasetName = String(input.name || `${license.clientName || 'Okliva'} CRM Veri Seti`).trim().slice(0, 120);

  try {
    const created = await graphRequest<{ id: string; name?: string }>({
      path: `${targetAdId}/adspixels`,
      method: 'POST',
      accessToken,
      body: { name: datasetName },
    });

    if (!created?.id) {
      throw httpError('Meta yeni veri seti ID döndürmedi.', 502);
    }

    const assets = readAvailableAssets(existing.availableAssets);
    const adAsset = assets.adAccounts.find((a) => a.id === targetAdId) || null;
    const newPixel: SanitizedPixelAsset = {
      id: String(created.id),
      name: String(created.name || datasetName),
      adAccountId: targetAdId,
      businessId: adAsset?.businessId || null,
      businessName: adAsset?.businessName || null,
    };
    const nextPixels = [newPixel, ...assets.pixels.filter((p) => p.id !== newPixel.id)];

    await prisma.clientMetaConnection.update({
      where: { licenseId: license.id },
      data: {
        adAccountId: targetAdId,
        adAccountName: adAsset?.name || existing.adAccountName,
        pixelId: newPixel.id,
        pixelName: newPixel.name,
        availableAssets: {
          ...assets,
          pixels: nextPixels,
        },
        lastError: null,
      },
    });

    return {
      dataset: newPixel,
      status: await getMetaHubConnectionStatus(license),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/permission|(#10)|(#200)|ads_management|business/i.test(msg)) {
      throw httpError(
        `Yeni veri seti oluşturma izni yok (${msg}). '+ Reklam Yönetimi İzni (Dalga 2)' ile yeniden yetkilendirin veya Meta Events Manager'daki mevcut Veri Seti ID'sini manuel girin.`,
        403
      );
    }
    throw httpError(`Meta veri seti oluşturulamadı: ${msg}`, 400);
  }
}

export async function selectMetaHubAssets(
  license: ClientLicense,
  input: {
    pageId?: string;
    igAccountId?: string | null;
    adAccountId?: string | null;
    pixelId?: string | null;
    autoCreateDataset?: boolean;
  }
) {
  const existing = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!existing) throw httpError('Önce Meta ile Bağlan adımını tamamlayın.', 404);

  const tokens = decryptTokens(existing.tokensEnc);
  const assets = readAvailableAssets(existing.availableAssets);
  const prevSubs =
    existing.subscriptions && typeof existing.subscriptions === 'object'
      ? (existing.subscriptions as Record<string, any>)
      : {};
  let subscriptions: Record<string, any> = { ...prevSubs };

  const nextPageId = input.pageId !== undefined ? input.pageId || null : existing.pageId;
  const pageAsset = assets.pages.find((p) => p.id === nextPageId) || null;
  const nextPageToken = nextPageId ? tokens.pageTokens?.[nextPageId] || tokens.pageAccessToken : tokens.pageAccessToken;

  const nextIgAccountId =
    input.igAccountId !== undefined
      ? input.igAccountId || null
      : pageAsset
        ? pageAsset.igAccountId
        : existing.igAccountId;
  const nextIgUsername = pageAsset && pageAsset.igAccountId === nextIgAccountId ? pageAsset.igUsername : existing.igUsername;

  const normalizedAdId =
    input.adAccountId !== undefined
      ? input.adAccountId
        ? `act_${normalizeAdAccountId(input.adAccountId)}`
        : null
      : existing.adAccountId;
  const adAsset = assets.adAccounts.find((a) => a.id === normalizedAdId) || null;

  let nextPixelId = input.pixelId !== undefined ? (input.pixelId ? String(input.pixelId).trim() : null) : existing.pixelId;
  let pixelAsset = nextPixelId ? assets.pixels.find((px) => px.id === nextPixelId) || null : null;
  let datasetWarning: string | null = null;
  let nextAvailablePixels = assets.pixels;

  if (normalizedAdId && !nextPixelId && tokens.userAccessToken) {
    const discovered = await discoverDatasetsForAdAccounts(assets.adAccounts, tokens.userAccessToken, normalizedAdId).catch(() => []);
    if (discovered.length > 0) {
      nextAvailablePixels = discovered;
      const match = discovered.find((p) => p.adAccountId === normalizedAdId) || null;
      if (match) {
        nextPixelId = match.id;
        pixelAsset = match;
      }
    }
    if (!nextPixelId && input.autoCreateDataset) {
      try {
        const created = await graphRequest<{ id: string; name?: string }>({
          path: `${normalizedAdId}/adspixels`,
          method: 'POST',
          accessToken: tokens.userAccessToken,
          body: { name: `${license.clientName || 'Okliva'} CRM Veri Seti` },
        });
        if (created?.id) {
          const newPx: SanitizedPixelAsset = {
            id: String(created.id),
            name: String(created.name || `${license.clientName || 'Okliva'} CRM Veri Seti`),
            adAccountId: normalizedAdId,
            businessId: adAsset?.businessId || null,
            businessName: adAsset?.businessName || null,
          };
          nextPixelId = newPx.id;
          pixelAsset = newPx;
          nextAvailablePixels = [newPx, ...nextAvailablePixels.filter((p) => p.id !== newPx.id)];
        }
      } catch (err) {
        datasetWarning = `Otomatik veri seti oluşturulamadı: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
  }

  // Allow manually entered Pixel/Dataset ID even if not yet in discovered list
  if (nextPixelId && !pixelAsset && tokens.userAccessToken) {
    try {
      const lookup = await graphRequest<{ id: string; name?: string }>({
        path: encodeURIComponent(nextPixelId),
        accessToken: tokens.userAccessToken,
        params: { fields: 'id,name' },
      });
      if (lookup?.id) {
        pixelAsset = {
          id: String(lookup.id),
          name: String(lookup.name || lookup.id),
          adAccountId: normalizedAdId,
        };
        nextAvailablePixels = [pixelAsset, ...nextAvailablePixels.filter((p) => p.id !== pixelAsset!.id)];
      }
    } catch {
      // keep manual pixelId as-is
    }
  }

  if (nextPageId && nextPageToken) {
    const subRes = await subscribePageAndIg({
      pageId: nextPageId,
      pageAccessToken: nextPageToken,
      igAccountId: nextIgAccountId,
    });
    subscriptions = { ...subscriptions, ...subRes };
  }

  const nextTokens: StoredMetaTokens = {
    ...tokens,
    pageAccessToken: nextPageToken || tokens.pageAccessToken,
  };

  await prisma.clientMetaConnection.update({
    where: { licenseId: license.id },
    data: {
      status: 'CONNECTED',
      pageId: nextPageId,
      pageName: pageAsset?.name || existing.pageName,
      igAccountId: nextIgAccountId,
      igUsername: nextIgUsername,
      adAccountId: normalizedAdId,
      adAccountName: adAsset?.name || existing.adAccountName,
      pixelId: nextPixelId,
      pixelName: pixelAsset?.name || (nextPixelId ? existing.pixelName || nextPixelId : null),
      availableAssets: {
        ...assets,
        pixels: nextAvailablePixels,
      },
      tokensEnc: encryptConfig(nextTokens),
      subscriptions,
      lastError: datasetWarning,
    },
  });

  const status = await getMetaHubConnectionStatus(license);
  return { ...status, datasetWarning };
}

export async function diagnoseMetaHubConnection(license: ClientLicense) {
  const [cfg, conn, recentDeliveries] = await Promise.all([
    getHubRawConfig(),
    prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } }),
    prisma.clientMetaWebhookDelivery.findMany({
      where: { licenseId: license.id },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, objectType: true, assetId: true, status: true, httpStatus: true, error: true, createdAt: true },
    }),
  ]);

  const checks: Array<{ key: string; label: string; ok: boolean; detail: string }> = [];

  if (!conn || conn.status === 'DISCONNECTED') {
    checks.push({ key: 'connection', label: 'Meta Bağlantısı', ok: false, detail: 'Henüz bağlı değil.' });
    return { ok: false, checks, recentDeliveries };
  }

  const tokens = decryptTokens(conn.tokensEnc);
  const pageToken = tokens.pageAccessToken || (conn.pageId ? tokens.pageTokens?.[conn.pageId] : undefined);

  // 1) Token validity
  if (tokens.userAccessToken) {
    try {
      const me = await graphRequest<{ id: string; name?: string }>({
        path: 'me',
        accessToken: tokens.userAccessToken,
        params: { fields: 'id,name' },
      });
      checks.push({
        key: 'tokenValid',
        label: 'Meta Token Geçerliliği',
        ok: true,
        detail: `Geçerli (${me.name || me.id}) · Bitiş: ${conn.tokenExpiresAt ? conn.tokenExpiresAt.toLocaleDateString('tr-TR') : 'belirtilmedi'}`,
      });
    } catch (err) {
      checks.push({
        key: 'tokenValid',
        label: 'Meta Token Geçerliliği',
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    checks.push({ key: 'tokenValid', label: 'Meta Token Geçerliliği', ok: false, detail: 'Kullanıcı tokenı bulunamadı.' });
  }

  // 2) Page subscribed_apps
  if (conn.pageId && pageToken) {
    try {
      const subs = await graphRequest<{ data?: Array<{ id: string; name?: string; subscribed_fields?: string[] }> }>({
        path: `${encodeURIComponent(conn.pageId)}/subscribed_apps`,
        accessToken: pageToken,
      });
      const ourApp = (subs.data || []).find((a) => String(a.id) === String(cfg.metaAppId));
      checks.push({
        key: 'pageSubscribed',
        label: 'Facebook Sayfa Webhook Aboneliği',
        ok: Boolean(ourApp),
        detail: ourApp
          ? `Abone (alanlar: ${(ourApp.subscribed_fields || []).join(', ') || 'varsayılan'})`
          : `Okliva App (${cfg.metaAppId}) sayfaya abone değil. "Seçimi Kaydet & Abone Ol" butonuna basın.`,
      });
    } catch (err) {
      checks.push({
        key: 'pageSubscribed',
        label: 'Facebook Sayfa Webhook Aboneliği',
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    checks.push({
      key: 'pageSubscribed',
      label: 'Facebook Sayfa Webhook Aboneliği',
      ok: false,
      detail: 'Facebook Sayfası seçili değil.',
    });
  }

  // 3) Instagram account check
  if (conn.igAccountId && pageToken) {
    try {
      const ig = await graphRequest<{ id: string; username?: string; name?: string }>({
        path: encodeURIComponent(conn.igAccountId),
        accessToken: pageToken,
        params: { fields: 'id,username,name' },
      });
      checks.push({
        key: 'instagramConnected',
        label: 'Instagram Hesap Erişimi',
        ok: true,
        detail: `Erişiliyor: @${ig.username || ig.id} (${ig.name || 'Instagram'})`,
      });
    } catch (err) {
      checks.push({
        key: 'instagramConnected',
        label: 'Instagram Hesap Erişimi',
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    checks.push({
      key: 'instagramConnected',
      label: 'Instagram Hesap Erişimi',
      ok: false,
      detail: 'Seçili Facebook Sayfasına bağlı Instagram Business hesabı yok.',
    });
  }

  // 4) Instagram DM conversations access
  if (conn.pageId && pageToken) {
    try {
      const igConvs = await graphRequest<{ data?: Array<{ id: string; updated_time?: string }> }>({
        path: `${encodeURIComponent(conn.pageId)}/conversations`,
        accessToken: pageToken,
        params: { platform: 'instagram', fields: 'id,updated_time', limit: 3 },
      });
      const count = Array.isArray(igConvs.data) ? igConvs.data.length : 0;
      checks.push({
        key: 'instagramMessagingAccessible',
        label: 'Instagram DM Okuma Erişimi',
        ok: true,
        detail:
          count > 0
            ? `Başarılı (${count}+ aktif IG DM konuşması görünüyor)`
            : 'Erişim var ancak konuşma bulunamadı. Instagram uygulamasında "Bağlı Araçlar → Mesajlara Erişime İzin Ver" ayarını kontrol edin.',
      });
    } catch (err) {
      checks.push({
        key: 'instagramMessagingAccessible',
        label: 'Instagram DM Okuma Erişimi',
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    // 5) Messenger conversations access
    try {
      const fbConvs = await graphRequest<{ data?: Array<{ id: string; updated_time?: string }> }>({
        path: `${encodeURIComponent(conn.pageId)}/conversations`,
        accessToken: pageToken,
        params: { platform: 'messenger', fields: 'id,updated_time', limit: 3 },
      });
      const count = Array.isArray(fbConvs.data) ? fbConvs.data.length : 0;
      checks.push({
        key: 'messengerAccessible',
        label: 'Messenger Okuma Erişimi',
        ok: true,
        detail: `Başarılı (${count}+ konuşma görünüyor)`,
      });
    } catch (err) {
      checks.push({
        key: 'messengerAccessible',
        label: 'Messenger Okuma Erişimi',
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 6) Dataset / Pixel check
  const assets = readAvailableAssets(conn.availableAssets);
  const matchingDatasets = conn.adAccountId
    ? assets.pixels.filter((p) => p.adAccountId === conn.adAccountId).length
    : assets.pixels.length;
  checks.push({
    key: 'datasetReady',
    label: 'CAPI Veri Seti (Pixel)',
    ok: Boolean(conn.pixelId),
    detail: conn.pixelId
      ? `Seçili: ${conn.pixelName || conn.pixelId} (${conn.pixelId}) · Bu reklam hesabında ${matchingDatasets} veri seti bulundu`
      : `Veri seti seçili değil (reklam hesabında ${matchingDatasets} veri seti bulundu).`,
  });

  // 7) Webhook delivery check
  checks.push({
    key: 'lastWebhook',
    label: 'Son Webhook Teslimatı',
    ok: Boolean(conn.lastWebhookAt),
    detail: conn.lastWebhookAt
      ? `Son olay: ${conn.lastWebhookAt.toLocaleString('tr-TR')}`
      : 'Henüz Okliva Hub üzerinden bu kliniğe ulaşan canlı webhook yok.',
  });

  return {
    ok: checks.every((c) => c.ok),
    checks,
    recentDeliveries,
  };
}

export async function syncMetaHubConversations(
  license: ClientLicense,
  opts: { platform?: 'instagram' | 'messenger' | 'all'; limit?: number } = {}
) {
  const conn = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!conn || !conn.pageId) {
    throw httpError('Bu lisans için bağlı Facebook Sayfası bulunamadı.', 400);
  }
  const tokens = decryptTokens(conn.tokensEnc);
  const pageToken = tokens.pageAccessToken || tokens.pageTokens?.[conn.pageId];
  if (!pageToken) {
    throw httpError('Sayfa erişim tokenı bulunamadı.', 400);
  }

  const maxConvs = Math.min(25, Math.max(3, Number(opts.limit || 10)));
  const platforms: Array<'instagram' | 'messenger'> =
    opts.platform === 'instagram'
      ? ['instagram']
      : opts.platform === 'messenger'
        ? ['messenger']
        : ['instagram', 'messenger'];

  const results: Array<{
    platform: 'instagram' | 'messenger';
    channelExternalId: string;
    threadId: string;
    senderId: string;
    senderName: string | null;
    messages: Array<{
      id: string;
      text: string;
      direction: 'INBOUND' | 'OUTBOUND';
      timestamp: string | null;
    }>;
  }> = [];

  for (const platform of platforms) {
    if (platform === 'instagram' && !conn.igAccountId) continue;
    const channelExternalId = platform === 'instagram' ? conn.igAccountId! : conn.pageId!;

    try {
      const resp = await graphRequest<{ data?: any[] }>({
        path: `${encodeURIComponent(conn.pageId!)}/conversations`,
        accessToken: pageToken,
        params: {
          platform,
          fields: 'id,updated_time,participants,messages.limit(10){id,message,from,to,created_time}',
          limit: maxConvs,
        },
      });
      for (const conv of resp.data || []) {
        const participants: any[] = Array.isArray(conv?.participants?.data) ? conv.participants.data : [];
        const other = participants.find(
          (p) => String(p?.id || '') !== String(conn.pageId) && String(p?.id || '') !== String(conn.igAccountId)
        );
        const senderId = String(other?.id || conv?.id || '');
        const senderName = other?.name || other?.username || null;
        const msgsRaw: any[] = Array.isArray(conv?.messages?.data) ? conv.messages.data : [];
        const messages = msgsRaw
          .filter((m) => m?.id && String(m?.message || '').trim())
          .map((m) => {
            const fromId = String(m?.from?.id || '');
            const isOutbound = fromId === String(conn.pageId) || fromId === String(conn.igAccountId);
            return {
              id: String(m.id),
              text: String(m.message).trim(),
              direction: (isOutbound ? 'OUTBOUND' : 'INBOUND') as 'INBOUND' | 'OUTBOUND',
              timestamp: m.created_time ? String(m.created_time) : null,
            };
          });
        if (messages.length > 0 && senderId) {
          results.push({
            platform,
            channelExternalId,
            threadId: senderId,
            senderId,
            senderName,
            messages,
          });
        }
      }
    } catch {
      // skip platform if inaccessible
    }
  }

  return {
    conversations: results,
  };
}

export async function completeWhatsAppEmbeddedSignup(
  license: ClientLicense,
  input: {
    code?: string;
    wabaId: string;
    phoneNumberId: string;
    displayPhoneNumber?: string;
  }
) {
  const cfg = await getHubRawConfig();
  if (!cfg.metaAppId || !cfg.metaAppSecret) {
    throw httpError('Okliva Merkezi Meta App bilgileri eksik.', 503);
  }

  const existing = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  const prevTokens = decryptTokens(existing?.tokensEnc);
  let whatsappAccessToken = prevTokens.whatsappAccessToken || prevTokens.userAccessToken || '';

  if (input.code) {
    const tokenResp = await graphRequest<{ access_token: string }>({
      path: 'oauth/access_token',
      params: {
        client_id: cfg.metaAppId,
        client_secret: cfg.metaAppSecret,
        code: input.code,
      },
    });
    if (tokenResp.access_token) {
      whatsappAccessToken = tokenResp.access_token;
    }
  }

  if (!whatsappAccessToken) {
    throw httpError('WhatsApp Embedded Signup yetkilendirme kodu veya geçerli erişim tokenı bulunamadı.', 400);
  }

  let displayPhoneNumber = input.displayPhoneNumber?.trim() || null;
  if (!displayPhoneNumber) {
    try {
      const phoneInfo = await graphRequest<{ display_phone_number?: string; verified_name?: string }>({
        path: encodeURIComponent(input.phoneNumberId),
        accessToken: whatsappAccessToken,
        params: { fields: 'display_phone_number,verified_name' },
      });
      displayPhoneNumber = phoneInfo.display_phone_number || null;
    } catch {
      // optional metadata lookup
    }
  }

  const waSub: { ok: boolean; error?: string } = { ok: false };
  try {
    await graphRequest({
      path: `${encodeURIComponent(input.wabaId)}/subscribed_apps`,
      method: 'POST',
      accessToken: whatsappAccessToken,
    });
    waSub.ok = true;
  } catch (err) {
    waSub.error = err instanceof Error ? err.message : String(err);
  }

  const prevSubs =
    existing?.subscriptions && typeof existing.subscriptions === 'object'
      ? (existing.subscriptions as Record<string, any>)
      : {};
  const nextSubs = { ...prevSubs, whatsapp: waSub };
  const nextTokens: StoredMetaTokens = { ...prevTokens, whatsappAccessToken };

  const prevScopes = existing?.scopes || [];
  const mergedScopes = Array.from(
    new Set([...prevScopes, 'whatsapp_business_management', 'whatsapp_business_messaging'])
  );

  await prisma.clientMetaConnection.upsert({
    where: { licenseId: license.id },
    create: {
      licenseId: license.id,
      status: 'CONNECTED',
      wabaId: input.wabaId,
      phoneNumberId: input.phoneNumberId,
      displayPhoneNumber,
      scopes: mergedScopes,
      tokensEnc: encryptConfig(nextTokens),
      subscriptions: nextSubs,
      lastError: waSub.ok ? null : waSub.error || null,
    },
    update: {
      status: 'CONNECTED',
      wabaId: input.wabaId,
      phoneNumberId: input.phoneNumberId,
      displayPhoneNumber: displayPhoneNumber || existing?.displayPhoneNumber || null,
      scopes: mergedScopes,
      tokensEnc: encryptConfig(nextTokens),
      subscriptions: nextSubs,
      lastError: waSub.ok ? null : waSub.error || null,
    },
  });

  return getMetaHubConnectionStatus(license);
}

export async function getMetaHubConnectionStatus(license: ClientLicense) {
  const [cfg, conn] = await Promise.all([
    getHubRawConfig(),
    prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } }),
  ]);

  const scopes = conn?.scopes || [];
  return {
    hubConfigured: Boolean(cfg.metaAppId && cfg.metaAppSecret),
    embeddedSignupConfigured: Boolean(cfg.metaAppId && cfg.metaAppSecret && cfg.metaEmbeddedSignupConfigId),
    appId: cfg.metaAppId || null,
    embeddedSignupConfigId: cfg.metaEmbeddedSignupConfigId || null,
    webhookUrl: `${cfg.metaHubPublicUrl}/api/webhooks/meta`,
    oauthRedirectUri: buildHubOAuthRedirectUri(cfg.metaHubPublicUrl),
    graphVersion: graphVersion(),
    connection: conn
      ? {
          status: conn.status,
          metaUserId: conn.metaUserId,
          metaUserName: conn.metaUserName,
          pageId: conn.pageId,
          pageName: conn.pageName,
          igAccountId: conn.igAccountId,
          igUsername: conn.igUsername,
          wabaId: conn.wabaId,
          phoneNumberId: conn.phoneNumberId,
          displayPhoneNumber: conn.displayPhoneNumber,
          adAccountId: conn.adAccountId,
          adAccountName: conn.adAccountName,
          pixelId: conn.pixelId,
          pixelName: conn.pixelName,
          scopes,
          hasAdsManagement: scopes.includes('ads_management'),
          availableAssets: readAvailableAssets(conn.availableAssets),
          subscriptions: conn.subscriptions || {},
          tokenExpiresAt: conn.tokenExpiresAt?.toISOString() || null,
          lastWebhookAt: conn.lastWebhookAt?.toISOString() || null,
          lastError: conn.lastError,
          updatedAt: conn.updatedAt.toISOString(),
        }
      : {
          status: 'DISCONNECTED',
          metaUserId: null,
          metaUserName: null,
          pageId: null,
          pageName: null,
          igAccountId: null,
          igUsername: null,
          wabaId: null,
          phoneNumberId: null,
          displayPhoneNumber: null,
          adAccountId: null,
          adAccountName: null,
          pixelId: null,
          pixelName: null,
          scopes: [],
          hasAdsManagement: false,
          availableAssets: { pages: [], adAccounts: [], pixels: [] },
          subscriptions: {},
          tokenExpiresAt: null,
          lastWebhookAt: null,
          lastError: null,
          updatedAt: null,
        },
  };
}

export async function disconnectMetaHub(
  license: ClientLicense,
  scope: 'all' | 'whatsapp' | 'page' | 'ads' = 'all'
) {
  const existing = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!existing) return getMetaHubConnectionStatus(license);

  const tokens = decryptTokens(existing.tokensEnc);
  const subs =
    existing.subscriptions && typeof existing.subscriptions === 'object'
      ? { ...(existing.subscriptions as Record<string, any>) }
      : {};

  let data: Record<string, any> = {};
  if (scope === 'all') {
    data = {
      status: 'DISCONNECTED',
      metaUserId: null,
      metaUserName: null,
      pageId: null,
      pageName: null,
      igAccountId: null,
      igUsername: null,
      wabaId: null,
      phoneNumberId: null,
      displayPhoneNumber: null,
      adAccountId: null,
      adAccountName: null,
      pixelId: null,
      pixelName: null,
      scopes: [],
      tokensEnc: null,
      availableAssets: null,
      subscriptions: null,
      tokenExpiresAt: null,
      lastError: null,
    };
  } else if (scope === 'whatsapp') {
    delete tokens.whatsappAccessToken;
    delete subs.whatsapp;
    const stillConnected = Boolean(existing.pageId || existing.adAccountId || existing.pixelId);
    data = {
      status: stillConnected ? existing.status : 'DISCONNECTED',
      wabaId: null,
      phoneNumberId: null,
      displayPhoneNumber: null,
      tokensEnc: encryptConfig(tokens),
      subscriptions: subs,
    };
  } else if (scope === 'page') {
    delete tokens.pageAccessToken;
    delete tokens.pageTokens;
    delete subs.page;
    delete subs.instagram;
    const stillConnected = Boolean(existing.phoneNumberId || existing.adAccountId || existing.pixelId);
    data = {
      status: stillConnected ? existing.status : 'DISCONNECTED',
      pageId: null,
      pageName: null,
      igAccountId: null,
      igUsername: null,
      tokensEnc: encryptConfig(tokens),
      subscriptions: subs,
    };
  } else if (scope === 'ads') {
    const stillConnected = Boolean(existing.phoneNumberId || existing.pageId);
    data = {
      status: stillConnected ? existing.status : 'DISCONNECTED',
      adAccountId: null,
      adAccountName: null,
      pixelId: null,
      pixelName: null,
    };
  }

  await prisma.clientMetaConnection.update({ where: { licenseId: license.id }, data });
  return getMetaHubConnectionStatus(license);
}

export async function sendMetaHubMessage(
  license: ClientLicense,
  input: {
    channel: 'WHATSAPP' | 'INSTAGRAM_DM' | 'MESSENGER';
    to: string;
    text?: string;
    template?: {
      name: string;
      language?: { code: string };
      components?: unknown[];
    };
  }
) {
  const conn = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!conn) throw httpError('Bu lisans için bağlı Meta hesabı bulunamadı.', 400);

  const tokens = decryptTokens(conn.tokensEnc);

  if (input.channel === 'WHATSAPP') {
    if (!conn.phoneNumberId) throw httpError('WhatsApp Cloud API numarası bağlı değil.', 400);
    const accessToken = tokens.whatsappAccessToken || tokens.userAccessToken;
    if (!accessToken) throw httpError('WhatsApp erişim tokenı bulunamadı.', 400);
    const toDigits = input.to.replace(/\D/g, '');
    const body = input.template
      ? {
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'template',
          template: input.template,
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: { preview_url: false, body: String(input.text || '').trim() },
        };
    const resp = await graphRequest<any>({
      path: `${encodeURIComponent(conn.phoneNumberId)}/messages`,
      method: 'POST',
      accessToken,
      body,
    });
    return {
      externalId: resp?.messages?.[0]?.id ? String(resp.messages[0].id) : null,
      channel: input.channel,
      raw: resp,
    };
  }

  const pageAccessToken = tokens.pageAccessToken || (conn.pageId ? tokens.pageTokens?.[conn.pageId] : undefined);
  if (!pageAccessToken) throw httpError('Facebook / Instagram sayfa erişim tokenı bulunamadı.', 400);
  const text = String(input.text || '').trim();
  if (!text) throw httpError('Mesaj metni boş olamaz.', 400);

  if (input.channel === 'MESSENGER') {
    if (!conn.pageId) throw httpError('Facebook Sayfası bağlı değil.', 400);
    const resp = await graphRequest<any>({
      path: `${encodeURIComponent(conn.pageId)}/messages`,
      method: 'POST',
      accessToken: pageAccessToken,
      body: {
        messaging_type: 'RESPONSE',
        recipient: { id: input.to },
        message: { text },
      },
    });
    return {
      externalId: resp?.message_id ? String(resp.message_id) : null,
      channel: input.channel,
      raw: resp,
    };
  }

  // INSTAGRAM_DM
  const targetNode = conn.igAccountId || conn.pageId;
  if (!targetNode) throw httpError('Instagram Business hesabı bağlı değil.', 400);
  const resp = await graphRequest<any>({
    path: `${encodeURIComponent(targetNode)}/messages`,
    method: 'POST',
    accessToken: pageAccessToken,
    body: {
      recipient: { id: input.to },
      message: { text },
    },
  });
  return {
    externalId: resp?.message_id ? String(resp.message_id) : null,
    channel: input.channel,
    raw: resp,
  };
}

export async function sendMetaHubCapiEvent(
  license: ClientLicense,
  input: {
    eventName: string;
    eventTime?: number;
    eventId?: string;
    leadEventSource?: string;
    testEventCode?: string;
    value?: number;
    currency?: string;
    customData?: Record<string, unknown>;
    userData: {
      email?: string | null;
      phone?: string | null;
      firstName?: string | null;
      lastName?: string | null;
      leadId?: string | null;
      externalId?: string | null;
    };
  }
) {
  const conn = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!conn || !conn.pixelId) {
    throw httpError('Bu lisans için bağlı Meta Pixel (Dataset ID) bulunamadı.', 400);
  }
  const tokens = decryptTokens(conn.tokensEnc);
  const accessToken = tokens.pageAccessToken || tokens.userAccessToken;
  if (!accessToken) {
    throw httpError('Meta CAPI için erişim tokenı bulunamadı.', 400);
  }

  const em = maybeHashSha256(input.userData.email, (s) => s.toLowerCase());
  const ph = maybeHashSha256(input.userData.phone, normalizePhoneForCapi);
  const fn = maybeHashSha256(input.userData.firstName, (s) => s.toLowerCase());
  const ln = maybeHashSha256(input.userData.lastName, (s) => s.toLowerCase());
  const leadId = input.userData.leadId ? String(input.userData.leadId).trim() : '';

  const user_data: Record<string, unknown> = {};
  if (em) user_data.em = [em];
  if (ph) user_data.ph = [ph];
  if (fn) user_data.fn = [fn];
  if (ln) user_data.ln = [ln];
  if (leadId) user_data.lead_id = leadId; // NEVER hash Meta leadgen_id
  if (input.userData.externalId) {
    user_data.external_id = [maybeHashSha256(input.userData.externalId, (s) => s.toLowerCase())];
  }

  const custom_data: Record<string, unknown> = {
    ...(input.customData || {}),
    event_source: 'crm',
    lead_event_source: input.leadEventSource || 'Okliva',
  };
  if (typeof input.value === 'number' && Number.isFinite(input.value)) {
    custom_data.value = input.value;
    custom_data.currency = input.currency || 'TRY';
  }

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: input.eventName,
        event_time: input.eventTime || Math.floor(Date.now() / 1000),
        action_source: 'system_generated',
        ...(input.eventId ? { event_id: input.eventId } : {}),
        user_data,
        custom_data,
      },
    ],
  };
  if (input.testEventCode) {
    body.test_event_code = input.testEventCode;
  }

  const resp = await graphRequest<any>({
    path: `${encodeURIComponent(conn.pixelId)}/events`,
    method: 'POST',
    accessToken,
    body,
  });
  return {
    pixelId: conn.pixelId,
    eventsReceived: resp?.events_received ?? 1,
    fbtraceId: resp?.fbtrace_id || null,
    raw: resp,
  };
}

const formMappingsCache = new Map<string, LeadFieldMappings>();

async function resolveFormMappings(formId: string, accessToken: string): Promise<LeadFieldMappings> {
  if (!formId) return fieldMappingsFromQuestions([]);
  const cached = formMappingsCache.get(formId);
  if (cached) return cached;
  try {
    const form = await graphRequest<any>({
      path: encodeURIComponent(formId),
      accessToken,
      params: { fields: 'questions' },
    });
    const mappings = fieldMappingsFromQuestions(form.questions);
    formMappingsCache.set(formId, mappings);
    return mappings;
  } catch {
    return fieldMappingsFromQuestions([]);
  }
}

async function normalizeLeadNode(data: any, pageId: string | null, accessToken: string): Promise<EnrichedLead> {
  const formId = data?.form_id ? String(data.form_id) : null;
  const mappings = formId ? await resolveFormMappings(formId, accessToken) : fieldMappingsFromQuestions([]);
  const fields = parseFieldData(data?.field_data);
  return {
    leadgenId: String(data?.id || ''),
    formId,
    pageId,
    name: resolveName(fields, mappings) || 'Meta Lead',
    phone: resolvePhone(fields, mappings.phone),
    email: resolveEmail(fields, mappings.email),
    campaignId: data?.campaign_id ? String(data.campaign_id) : null,
    campaignName: data?.campaign_name ? String(data.campaign_name) : null,
    adsetId: data?.adset_id ? String(data.adset_id) : null,
    adsetName: data?.adset_name ? String(data.adset_name) : null,
    adId: data?.ad_id ? String(data.ad_id) : null,
    adName: data?.ad_name ? String(data.ad_name) : null,
    platform: data?.platform ? String(data.platform) : null,
    isOrganic: Boolean(data?.is_organic),
    createdTime: data?.created_time ? String(data.created_time) : null,
    rawFieldData: data?.field_data || [],
  };
}

export async function syncMetaHubLeads(
  license: ClientLicense,
  opts: { since?: string; limit?: number } = {}
): Promise<{ pageId: string; formsChecked: number; leads: EnrichedLead[] }> {
  const conn = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!conn || !conn.pageId) {
    throw httpError('Bu lisans için bağlı Facebook Sayfası bulunamadı.', 400);
  }
  const tokens = decryptTokens(conn.tokensEnc);
  const accessToken = tokens.pageAccessToken || tokens.pageTokens?.[conn.pageId] || tokens.userAccessToken;
  if (!accessToken) {
    throw httpError('Sayfa erişim tokenı bulunamadı.', 400);
  }

  const maxPerForm = Math.min(200, Math.max(10, Number(opts.limit || 50)));
  const forms = await graphGetAll<{ id: string; name?: string; status?: string }>({
    path: `${encodeURIComponent(conn.pageId)}/leadgen_forms`,
    accessToken,
    params: { fields: 'id,name,status', limit: 50 },
    maxPages: 5,
  });

  const sinceMs = opts.since ? new Date(opts.since).getTime() : 0;
  const leads: EnrichedLead[] = [];

  for (const form of forms) {
    const params: Record<string, string | number> = {
      fields:
        'id,created_time,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id,platform,is_organic,field_data',
      limit: maxPerForm,
    };
    if (sinceMs > 0 && !Number.isNaN(sinceMs)) {
      params.filtering = JSON.stringify([
        { field: 'time_created', operator: 'GREATER_THAN', value: Math.floor(sinceMs / 1000) },
      ]);
    }
    const rawLeads = await graphGetAll<any>({
      path: `${encodeURIComponent(form.id)}/leads`,
      accessToken,
      params,
      maxPages: 3,
    }).catch(() => []);

    for (const raw of rawLeads) {
      if (!raw?.id) continue;
      leads.push(await normalizeLeadNode(raw, conn.pageId, accessToken));
    }
  }

  return {
    pageId: conn.pageId,
    formsChecked: forms.length,
    leads,
  };
}

export async function fetchMetaHubAdsOverview(
  license: ClientLicense,
  opts: { datePreset?: string; since?: string; until?: string } = {}
) {
  const conn = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!conn || !conn.adAccountId) {
    throw httpError('Bu lisans için bağlı Meta Reklam Hesabı bulunamadı.', 400);
  }
  const tokens = decryptTokens(conn.tokensEnc);
  const accessToken = tokens.userAccessToken || tokens.pageAccessToken;
  if (!accessToken) {
    throw httpError('Reklam hesabı erişim tokenı bulunamadı.', 400);
  }

  const adAccountNode = `act_${normalizeAdAccountId(conn.adAccountId)}`;
  const insightParams: Record<string, string | number> = {
    fields:
      'campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,reach,clicks,ctr,cpc,cpm,actions,cost_per_action_type',
    limit: 200,
  };
  if (opts.since && opts.until) {
    insightParams.time_range = JSON.stringify({ since: opts.since, until: opts.until });
  } else {
    insightParams.date_preset = opts.datePreset || 'last_30d';
  }

  const [campaigns, adsets, ads, campaignInsights, adInsights] = await Promise.all([
    graphGetAll<any>({
      path: `${adAccountNode}/campaigns`,
      accessToken,
      params: { fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,created_time,updated_time', limit: 100 },
      maxPages: 3,
    }).catch(() => []),
    graphGetAll<any>({
      path: `${adAccountNode}/adsets`,
      accessToken,
      params: { fields: 'id,name,campaign_id,status,effective_status,daily_budget,lifetime_budget,optimization_goal', limit: 150 },
      maxPages: 3,
    }).catch(() => []),
    graphGetAll<any>({
      path: `${adAccountNode}/ads`,
      accessToken,
      params: { fields: 'id,name,campaign_id,adset_id,status,effective_status,creative{id,name,title,body}', limit: 150 },
      maxPages: 3,
    }).catch(() => []),
    graphGetAll<any>({
      path: `${adAccountNode}/insights`,
      accessToken,
      params: { ...insightParams, level: 'campaign' },
      maxPages: 3,
    }).catch(() => []),
    graphGetAll<any>({
      path: `${adAccountNode}/insights`,
      accessToken,
      params: { ...insightParams, level: 'ad' },
      maxPages: 3,
    }).catch(() => []),
  ]);

  return {
    adAccountId: adAccountNode,
    adAccountName: conn.adAccountName,
    hasAdsManagement: (conn.scopes || []).includes('ads_management'),
    campaigns,
    adsets,
    ads,
    campaignInsights,
    adInsights,
  };
}

export async function mutateMetaHubAdEntity(
  license: ClientLicense,
  input: {
    entityId: string;
    entityType: 'campaign' | 'adset' | 'ad';
    status?: 'ACTIVE' | 'PAUSED';
    dailyBudgetCents?: number;
  }
) {
  const conn = await prisma.clientMetaConnection.findUnique({ where: { licenseId: license.id } });
  if (!conn || !conn.adAccountId) {
    throw httpError('Bu lisans için bağlı Meta Reklam Hesabı bulunamadı.', 400);
  }
  if (!(conn.scopes || []).includes('ads_management')) {
    throw httpError(
      'Dalga 2 (ads_management) izni henüz onaylanmadı veya bu bağlantı için verilmedi. Reklamı değiştirmek için izni yeniden yetkilendirin.',
      403
    );
  }
  const tokens = decryptTokens(conn.tokensEnc);
  const accessToken = tokens.userAccessToken;
  if (!accessToken) {
    throw httpError('Reklam yönetimi erişim tokenı bulunamadı.', 400);
  }

  const body: Record<string, unknown> = {};
  if (input.status) body.status = input.status;
  if (typeof input.dailyBudgetCents === 'number' && input.dailyBudgetCents > 0) {
    body.daily_budget = Math.round(input.dailyBudgetCents);
  }
  if (Object.keys(body).length === 0) {
    throw httpError('Güncellenecek en az bir alan (status veya dailyBudgetCents) belirtin.', 400);
  }

  const resp = await graphRequest<any>({
    path: encodeURIComponent(input.entityId),
    method: 'POST',
    accessToken,
    body,
  });

  return {
    entityId: input.entityId,
    entityType: input.entityType,
    applied: body,
    raw: resp,
  };
}

export async function routeMetaWebhookToClients(body: any): Promise<{ matchedCount: number }> {
  const object = String(body?.object || '').trim();
  const entries = Array.isArray(body?.entry) ? body.entry : [];
  if (!object || entries.length === 0) return { matchedCount: 0 };

  const pageIds = new Set<string>();
  const igAccountIds = new Set<string>();
  const wabaIds = new Set<string>();
  const phoneNumberIds = new Set<string>();

  if (object === 'page') {
    for (const entry of entries) {
      if (entry?.id) pageIds.add(String(entry.id));
    }
  } else if (object === 'instagram') {
    for (const entry of entries) {
      if (entry?.id) igAccountIds.add(String(entry.id));
      for (const msgItem of Array.isArray(entry?.messaging) ? entry.messaging : []) {
        if (msgItem?.recipient?.id) igAccountIds.add(String(msgItem.recipient.id));
        if (msgItem?.sender?.id) igAccountIds.add(String(msgItem.sender.id));
      }
    }
  } else if (object === 'whatsapp_business_account') {
    for (const entry of entries) {
      if (entry?.id) wabaIds.add(String(entry.id));
      for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
        const pnId = change?.value?.metadata?.phone_number_id;
        if (pnId) phoneNumberIds.add(String(pnId));
      }
    }
  } else {
    return { matchedCount: 0 };
  }

  const orConditions: any[] = [];
  if (pageIds.size > 0) orConditions.push({ pageId: { in: Array.from(pageIds) } });
  if (igAccountIds.size > 0) orConditions.push({ igAccountId: { in: Array.from(igAccountIds) } });
  if (wabaIds.size > 0) orConditions.push({ wabaId: { in: Array.from(wabaIds) } });
  if (phoneNumberIds.size > 0) orConditions.push({ phoneNumberId: { in: Array.from(phoneNumberIds) } });
  if (orConditions.length === 0) return { matchedCount: 0 };

  const connections = await prisma.clientMetaConnection.findMany({
    where: {
      status: { in: ['CONNECTED', 'PENDING_SELECTION'] },
      OR: orConditions,
      license: { status: 'ACTIVE' },
    },
    include: { license: true },
  });

  if (connections.length === 0) return { matchedCount: 0 };

  for (const conn of connections) {
    const license = conn.license;
    const assetId =
      object === 'page'
        ? conn.pageId
        : object === 'instagram'
          ? conn.igAccountId
          : conn.phoneNumberId || conn.wabaId;

    const enrichedLeads: EnrichedLead[] = [];
    if (object === 'page') {
      const tokens = decryptTokens(conn.tokensEnc);
      const pageAccessToken = tokens.pageAccessToken || (conn.pageId ? tokens.pageTokens?.[conn.pageId] : undefined);
      if (pageAccessToken) {
        for (const entry of entries) {
          if (conn.pageId && String(entry?.id || '') !== conn.pageId) continue;
          for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
            if (change?.field !== 'leadgen') continue;
            const leadgenId = String(change?.value?.leadgen_id || '');
            if (!leadgenId) continue;
            try {
              const leadData = await graphRequest<any>({
                path: encodeURIComponent(leadgenId),
                accessToken: pageAccessToken,
                params: {
                  fields:
                    'id,created_time,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id,platform,is_organic,field_data',
                },
              });
              enrichedLeads.push(await normalizeLeadNode(leadData, conn.pageId, pageAccessToken));
            } catch (err) {
              console.warn(
                `[meta-hub] leadgen enrichment failed (${leadgenId}):`,
                err instanceof Error ? err.message : String(err)
              );
            }
          }
        }
      }
    }

    const targetBase = (license.lastInstanceUrl || license.instanceUrl || '').trim().replace(/\/+$/, '');
    const envelope = {
      source: 'okliva-meta-hub',
      receivedAt: new Date().toISOString(),
      object,
      assetId: assetId || null,
      payload: body,
      enrichedLeads,
    };

    if (!targetBase) {
      await prisma.clientMetaWebhookDelivery
        .create({
          data: {
            licenseId: license.id,
            objectType: object,
            assetId: assetId || null,
            targetUrl: null,
            status: 'NO_TARGET',
            error: 'Klinik instanceUrl henüz bildirilmedi.',
            payload: envelope as any,
          },
        })
        .catch(() => {});
      continue;
    }

    const targetUrl = `${targetBase}/api/webhooks/meta-hub`;
    const rawJson = JSON.stringify(envelope);
    const hubSignature = `sha256=${crypto.createHmac('sha256', license.clientKey).update(rawJson).digest('hex')}`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      let resStatus = 0;
      let errText: string | null = null;
      try {
        const res = await fetch(targetUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-okliva-client-key': license.clientKey,
            'x-okliva-hub-signature': hubSignature,
          },
          body: rawJson,
          signal: controller.signal,
        });
        resStatus = res.status;
        if (!res.ok) {
          errText = (await res.text().catch(() => '')).slice(0, 400) || `HTTP ${res.status}`;
        }
      } finally {
        clearTimeout(timer);
      }

      await Promise.all([
        prisma.clientMetaConnection
          .update({
            where: { id: conn.id },
            data: { lastWebhookAt: new Date(), ...(errText ? { lastError: errText } : {}) },
          })
          .catch(() => {}),
        prisma.clientMetaWebhookDelivery
          .create({
            data: {
              licenseId: license.id,
              objectType: object,
              assetId: assetId || null,
              targetUrl,
              status: errText ? 'FAILED' : 'DELIVERED',
              httpStatus: resStatus || null,
              error: errText,
              payload: envelope as any,
            },
          })
          .catch(() => {}),
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await Promise.all([
        prisma.clientMetaConnection
          .update({ where: { id: conn.id }, data: { lastError: message } })
          .catch(() => {}),
        prisma.clientMetaWebhookDelivery
          .create({
            data: {
              licenseId: license.id,
              objectType: object,
              assetId: assetId || null,
              targetUrl,
              status: 'FAILED',
              error: message,
              payload: envelope as any,
            },
          })
          .catch(() => {}),
      ]);
    }
  }

  return { matchedCount: connections.length };
}
