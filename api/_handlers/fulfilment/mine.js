import { db } from '../_lib/firebase-admin.js';
import { requireUser, requireRole } from '../_lib/auth.js';
import { send, methodNotAllowed } from '../_lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  try {
    const user = await requireUser(req);
    requireRole(user, ['supplier', 'admin']);

    const query = user.role === 'admin'
      ? db.collection('supplierFulfilments').limit(100)
      : db.collection('supplierFulfilments').where('supplierUid', '==', user.uid).limit(100);
    const snapshot = await query.get();
    const results = [];

    for (const item of snapshot.docs) {
      const fulfilment = item.data();
      if (user.role !== 'admin' && fulfilment.supplierUid !== user.uid) continue;
      const orderDoc = await db.collection('orders').doc(fulfilment.orderId).get();
      if (!orderDoc.exists) continue;
      const order = orderDoc.data();
      results.push({
        id: item.id,
        orderId: fulfilment.orderId,
        supplierId: fulfilment.supplierId,
        status: fulfilment.status,
        trackingNumber: fulfilment.trackingNumber || '',
        trackingUrl: fulfilment.trackingUrl || '',
        customer: {
          firstName: order.customer?.firstName || '',
          lastName: order.customer?.lastName || '',
          phone: order.customer?.phone || ''
        },
        deliveryAddress: order.deliveryAddress || {},
        items: fulfilment.items || [],
        total: order.total,
        currency: order.currency || 'ZAR',
        createdAt: order.createdAt?.toDate?.()?.toISOString?.() || null
      });
    }

    results.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return send(res, 200, { fulfilments: results });
  } catch (error) {
    return send(res, error.statusCode || 500, { error: error.message || 'Could not load supplier orders.' });
  }
}
