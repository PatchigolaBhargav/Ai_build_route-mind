import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "../../db";
import { routeApprovals } from "../../db/schema";
import { ChatGPTUser, getChatGPTUser } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

const DEVICE_COOKIE = "routemind-device-id";
const DEVICE_ID_PATTERN = /^[a-zA-Z0-9-]{16,64}$/;

type ApprovalPayload = {
  planId?: string;
  scenario?: string;
  engine?: string;
  metrics?: unknown;
  routes?: unknown;
};

type ResolvedUser = {
  user: ChatGPTUser;
  newDeviceId?: string;
};

function getPartnerIds(routes: unknown): string[] {
  if (!Array.isArray(routes)) return [];
  return routes.flatMap((route) => {
    if (!route || typeof route !== "object") return [];
    const vehicle = (route as { vehicle?: unknown }).vehicle;
    if (!vehicle || typeof vehicle !== "object") return [];
    const id = (vehicle as { id?: unknown }).id;
    return typeof id === "string" && id ? [id] : [];
  });
}

async function dispatchBackendApproval(payload: ApprovalPayload, supervisorId: string): Promise<string> {
  const optimizerUrl = process.env.ROUTEMIND_OPTIMIZER_INTERNAL_URL;
  const apiKey = process.env.ROUTEMIND_API_KEY;
  if (!optimizerUrl || !apiKey || !payload.planId) return "queued";

  try {
    const approvalResponse = await fetch(new URL(`api/plans/${payload.planId}/approve`, `${optimizerUrl}/`), {
      method: "POST",
      headers: { "content-type": "application/json", "x-routemind-key": apiKey },
      body: JSON.stringify({ supervisor_id: supervisorId }),
      cache: "no-store",
    });
    if (!approvalResponse.ok) return "queued";

    const partnerIds = getPartnerIds(payload.routes);
    if (partnerIds.length === 0) return "approved";
    const notificationResponse = await fetch(new URL("api/notifications", `${optimizerUrl}/`), {
      method: "POST",
      headers: { "content-type": "application/json", "x-routemind-key": apiKey },
      body: JSON.stringify({
        plan_id: payload.planId,
        partner_ids: partnerIds,
        message: `RouteMind plan ${payload.planId} approved. Refresh your route manifest.`,
      }),
      cache: "no-store",
    });
    if (!notificationResponse.ok) return "approved";

    const result = await notificationResponse.json() as { notifications?: Array<{ status?: string }> };
    const statuses = result.notifications?.map((item) => item.status).filter(Boolean) ?? [];
    return statuses.length > 0 && statuses.every((status) => status === "sent") ? "sent" : "simulated";
  } catch {
    return "queued";
  }
}

async function resolveUser(request: NextRequest): Promise<ResolvedUser> {
  const chatGptUser = await getChatGPTUser();
  if (chatGptUser) return { user: chatGptUser };

  const existingDeviceId = request.cookies.get(DEVICE_COOKIE)?.value;
  const deviceId = existingDeviceId && DEVICE_ID_PATTERN.test(existingDeviceId)
    ? existingDeviceId
    : crypto.randomUUID();

  return {
    user: {
      userId: `device:${deviceId}`,
      displayName: "RouteMind demo supervisor",
      email: "demo@routemind.local",
      fullName: null,
    },
    newDeviceId: deviceId === existingDeviceId ? undefined : deviceId,
  };
}

function jsonResponse(
  request: NextRequest,
  body: unknown,
  init: ResponseInit | undefined,
  newDeviceId?: string,
) {
  const response = NextResponse.json(body, init);
  if (newDeviceId) {
    response.cookies.set(DEVICE_COOKIE, newDeviceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}

export async function GET(request: NextRequest) {
  const { user, newDeviceId } = await resolveUser(request);
  const rows = await getDb()
    .select({
      id: routeApprovals.id,
      planId: routeApprovals.planId,
      scenario: routeApprovals.scenario,
      engine: routeApprovals.engine,
      status: routeApprovals.status,
      notificationStatus: routeApprovals.notificationStatus,
      approvedAt: routeApprovals.approvedAt,
    })
    .from(routeApprovals)
    .where(eq(routeApprovals.userId, user.userId))
    .orderBy(desc(routeApprovals.createdAt))
    .limit(10);

  return jsonResponse(request, { approvals: rows }, undefined, newDeviceId);
}

export async function POST(request: NextRequest) {
  const { user, newDeviceId } = await resolveUser(request);

  let payload: ApprovalPayload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(request, { error: "Invalid JSON body" }, { status: 400 }, newDeviceId);
  }

  if (!payload.planId || !payload.scenario || !payload.engine || !payload.metrics || !payload.routes) {
    return jsonResponse(
      request,
      { error: "Plan id, scenario, engine, metrics and routes are required" },
      { status: 422 },
      newDeviceId,
    );
  }

  const now = new Date();
  const id = crypto.randomUUID();
  await getDb().insert(routeApprovals).values({
    id,
    userId: user.userId,
    userEmail: user.email,
    planId: payload.planId,
    scenario: payload.scenario,
    status: "approved",
    engine: payload.engine,
    metricsJson: JSON.stringify(payload.metrics),
    routesJson: JSON.stringify(payload.routes),
    notificationStatus: "queued",
    approvedAt: now,
    createdAt: now,
  });

  const notificationStatus = await dispatchBackendApproval(payload, user.userId);
  if (notificationStatus !== "queued") {
    await getDb()
      .update(routeApprovals)
      .set({ notificationStatus })
      .where(eq(routeApprovals.id, id));
  }

  return jsonResponse(
    request,
    { id, status: "approved", notificationStatus, approvedAt: now.toISOString() },
    { status: 201 },
    newDeviceId,
  );
}
