import { db } from '../_lib/firebase-admin.js';
import { requireUser, requireRole } from '../_lib/auth.js';
import { send, methodNotAllowed } from '../_lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  try {
    const user = await requireUser(req);
    requireRole(user, ['distributor']);
    const [ordersSnapshot, ledgerSnapshot] = await Promise.all([
      db.collection('orders').where('distributorUid', '==', user.uid).limit(500).get(),
      db.collection('commissionLedger').where('distributorUid', '==', user.uid).limit(1000).get()
    ]);

    const orders = ordersSnapshot.docs.map(doc => {
      const order = doc.data();
      return {
        id: doc.id,
        status: order.status || 'unknown',
        paymentStatus: order.paymentStatus || 'pending',
        total: Number(order.total || 0),
        storeSlug: order.storeSlug || '',
        itemCount: (order.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0),
        createdAt: order.createdAt?.toDate?.()?.toISOString?.() || null
      };
    }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    let totalSales = 0;
    orders.forEach(order => {
      if (order.paymentStatus === 'paid') totalSales += order.total;
    });

    let pendingFulfilment = 0;
    let pendingReturnPeriod = 0;
    let settled = 0;
    ledgerSnapshot.docs.forEach(doc => {
      const entry = doc.data();
      const amount = Number(entry.amount || 0);
      if (entry.status === 'settled') settled += amount;
      else if (entry.status === 'pending_return_period') pendingReturnPeriod += amount;
      else pendingFulfilment += amount;
    });

    return send(res, 200, {
      summary: {
        totalOrders: orders.filter(order => order.paymentStatus === 'paid').length,
        totalSales: Math.round(totalSales * 100) / 100,
        pendingFulfilmentCommission: Math.round(pendingFulfilment * 100) / 100,
        pendingReturnPeriodCommission: Math.round(pendingReturnPeriod * 100) / 100,
        settledCommission: Math.round(settled * 100) / 100
      },
      orders: orders.slice(0, 30)
    });
  } catch (error) {
    return send(res, error.statusCode || 500, { error: error.message || 'Could not load distributor overview.' });
  }
}
