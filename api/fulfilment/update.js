import { db, FieldValue } from '../_lib/firebase-admin.js';
import { requireUser, requireRole } from '../_lib/auth.js';
import { readJson, cleanText, send, methodNotAllowed } from '../_lib/http.js';

const transitions = {
  awaiting_acceptance: ['accepted', 'rejected'],
  accepted: ['processing'],
  processing: ['ready_for_dispatch'],
  ready_for_dispatch: ['dispatched'],
  dispatched: ['in_transit', 'delivered'],
  in_transit: ['delivered']
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  try {
    const user = await requireUser(req);
    requireRole(user, ['supplier', 'admin']);
    const body = readJson(req);
    const fulfilmentId = cleanText(body.fulfilmentId, 180);
    const nextStatus = cleanText(body.status, 40);
    const trackingNumber = cleanText(body.trackingNumber, 100);
    const trackingUrl = cleanText(body.trackingUrl, 500);

    if (!fulfilmentId || !['accepted', 'processing', 'ready_for_dispatch', 'dispatched', 'in_transit', 'delivered', 'rejected'].includes(nextStatus)) {
      return send(res, 400, { error: 'Choose a valid fulfilment update.' });
    }
    if (trackingUrl) {
      let parsed;
      try { parsed = new URL(trackingUrl); } catch { return send(res, 400, { error: 'Enter a valid tracking URL.' }); }
      if (parsed.protocol !== 'https:') return send(res, 400, { error: 'Tracking links must use HTTPS.' });
    }

    const fulfilmentRef = db.collection('supplierFulfilments').doc(fulfilmentId);
    const fulfilmentDoc = await fulfilmentRef.get();
    if (!fulfilmentDoc.exists) return send(res, 404, { error: 'Supplier fulfilment not found.' });
    const fulfilment = fulfilmentDoc.data();
    if (user.role !== 'admin' && fulfilment.supplierUid !== user.uid) {
      return send(res, 403, { error: 'You are not authorised to update this fulfilment.' });
    }
    const allowed = transitions[fulfilment.status] || [];
    if (!allowed.includes(nextStatus)) {
      return send(res, 409, { error: 'This update is not allowed from the current status (' + fulfilment.status + ').' });
    }
    if (nextStatus === 'dispatched' && !trackingNumber && !trackingUrl) {
      return send(res, 400, { error: 'Add a tracking number or tracking URL before dispatching.' });
    }

    const orderRef = db.collection('orders').doc(fulfilment.orderId);
    await db.runTransaction(async transaction => {
      const latest = await transaction.get(fulfilmentRef);
      if (!latest.exists || latest.data().status !== fulfilment.status) {
        throw Object.assign(new Error('This order was updated elsewhere. Refresh and try again.'), { statusCode: 409 });
      }
      const now = FieldValue.serverTimestamp();
      transaction.update(fulfilmentRef, {
        status: nextStatus,
        trackingNumber: trackingNumber || fulfilment.trackingNumber || '',
        trackingUrl: trackingUrl || fulfilment.trackingUrl || '',
        rejectedReason: nextStatus === 'rejected' ? cleanText(body.reason, 500) : FieldValue.delete(),
        updatedAt: now
      });
      transaction.update(orderRef, {
        status: nextStatus === 'rejected' ? 'supplier_rejected' : nextStatus,
        updatedAt: now,
        ...(nextStatus === 'delivered' ? { deliveredAt: now } : {})
      });
    });

    if (nextStatus === 'delivered') {
      const ledger = await db.collection('commissionLedger').where('orderId', '==', fulfilment.orderId).get();
      const batch = db.batch();
      ledger.docs.forEach(doc => batch.update(doc.ref, {
        status: 'pending_return_period',
        deliveredAt: FieldValue.serverTimestamp(),
        requiresSettlementReview: true
      }));
      if (!ledger.empty) await batch.commit();
    }

    await db.collection('auditLogs').add({
      actorUid: user.uid,
      actorRole: user.role,
      action: 'supplier_fulfilment.' + nextStatus,
      entityType: 'supplierFulfilment',
      entityId: fulfilmentId,
      orderId: fulfilment.orderId,
      createdAt: FieldValue.serverTimestamp()
    });

    return send(res, 200, { fulfilmentId, status: nextStatus });
  } catch (error) {
    return send(res, error.statusCode || 500, { error: error.message || 'Could not update supplier fulfilment.' });
  }
}
