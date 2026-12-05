import { onRequest } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { validateInboundLabPayload, verifyLabWebhookHmac } from "./labWebhookCore";

export { validateInboundLabPayload, verifyLabWebhookHmac };

const MAX_WEBHOOK_BYTES = 256 * 1024;

/**
 * HTTPS Webhook: Receives HMAC-SHA256 authenticated diagnostic lab report deliveries
 * from NABL-accredited Indian lab partners and persists them transactionally into
 * `users/{uid}/inboundLabReports/{deliveryId}` + an immutable audit trail entry.
 *
 * Client writes to `inboundLabReports` are denied in `firestore.rules` (except owner
 * status transitions `'pending_review' -> 'imported' | 'dismissed'`).
 */
export const inboundLabWebhook = onRequest(
  {
    region: "asia-south1",
    cors: false,
    maxInstances: 10,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }

    const secret = process.env.LAB_WEBHOOK_SECRET?.trim();
    if (!secret) {
      res.status(503).json({
        error: "Service Unavailable",
        message: "LAB_WEBHOOK_SECRET is not configured on Cloud Functions.",
      });
      return;
    }

    const rawBody = req.rawBody ? req.rawBody : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");
    if (rawBody.byteLength > MAX_WEBHOOK_BYTES) {
      res.status(413).json({ error: "Payload Too Large", message: "Webhook exceeds 256 KB limit." });
      return;
    }

    const signatureHeader =
      (req.headers["x-aegis-lab-signature"] as string | undefined) ||
      (req.headers["x-lab-signature-256"] as string | undefined) ||
      (req.headers["x-webhook-signature"] as string | undefined);
    const timestampHeader = req.headers["x-aegis-lab-timestamp"] as string | undefined;

    const hmacResult = verifyLabWebhookHmac({
      rawBody,
      signatureHeader,
      timestampHeader,
      secret,
    });
    if (!hmacResult.valid) {
      res.status(401).json({
        error: "Unauthorized",
        reason: hmacResult.reason || "invalid_signature",
      });
      return;
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody.toString("utf8"));
    } catch {
      res.status(400).json({ error: "Bad Request", message: "Invalid JSON body." });
      return;
    }

    const validated = validateInboundLabPayload(parsedBody, rawBody.toString("utf8"));
    if (!validated.ok) {
      res.status(400).json({ error: "Bad Request", message: validated.error });
      return;
    }

    const delivery = validated.data;
    const db = getFirestore();
    const deliveryRef = db.doc(`users/${delivery.userId}/inboundLabReports/${delivery.deliveryId}`);
    const auditRef = db.collection(`users/${delivery.userId}/auditLogs`).doc();

    try {
      const outcome = await db.runTransaction(async (tx) => {
        const existing = await tx.get(deliveryRef);
        if (existing.exists) {
          return { duplicate: true as const };
        }

        tx.set(deliveryRef, {
          deliveryId: delivery.deliveryId,
          partnerId: delivery.partnerId,
          externalOrderId: delivery.externalOrderId,
          profileId: delivery.profileId,
          labName: delivery.labName,
          ...(delivery.nablAccreditationId
            ? { nablAccreditationId: delivery.nablAccreditationId }
            : {}),
          reportTitle: delivery.reportTitle,
          reportDate: delivery.reportDate,
          biomarkers: delivery.biomarkers,
          biomarkerCount: delivery.biomarkers.length,
          payloadSha256: delivery.payloadSha256,
          signatureVerified: true,
          status: "pending_review",
          receivedAt: FieldValue.serverTimestamp(),
        });

        tx.set(auditRef, {
          action: "INBOUND_LAB_WEBHOOK_RECEIVED",
          resourceId: delivery.deliveryId,
          actor: delivery.userId,
          timestamp: FieldValue.serverTimestamp(),
          details: `Verified lab report (${delivery.biomarkers.length} markers) received from ${delivery.labName}`,
          sha256Checksum: delivery.payloadSha256,
          source: delivery.partnerId.slice(0, 64),
        });

        return { duplicate: false as const };
      });

      res.status(200).json({
        status: outcome.duplicate ? "duplicate_ignored" : "persisted",
        deliveryId: delivery.deliveryId,
        partnerId: delivery.partnerId,
        externalOrderId: delivery.externalOrderId,
        biomarkerCount: delivery.biomarkers.length,
        processedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error("[inboundLabWebhook] Persistence failed:", err);
      res.status(500).json({
        error: "Internal Server Error",
        message: "Failed to persist inbound lab report.",
      });
    }
  },
);
