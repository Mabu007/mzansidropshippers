import { db, FieldValue } from '../_lib/firebase-admin.js';
import { requireUser, requireRole } from '../_lib/auth.js';
import { minimumRetailForCommission } from '../_lib/pricing.js';
import { readJson, cleanText, numberValue, send, methodNotAllowed } from '../_lib/http.js';

export default async function handler(req, res) {
  try {
    const admin = await requireUser(req);
    requireRole(admin, ['admin']);
    if (req.method === 'GET') {
      const snapshot = await db.collection('products').where('status', '==', 'pending_approval').limit(100).get();
      return send(res, 200, { products: snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
    const body = readJson(req);
    const id = cleanText(body.productId, 128);
    const action = cleanText(body.action, 20);
    if (!id || !['approve', 'reject'].includes(action)) return send(res, 400, { error: 'Invalid product review request.' });
    const ref = db.collection('products').doc(id);
    const snapshot = await ref.get();
    if (!snapshot.exists) return send(res, 404, { error: 'Product not found.' });
    const product = snapshot.data();

    if (action === 'reject') {
      await ref.update({ status: 'rejected', isActive: false, reviewedBy: admin.uid,
        reviewedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      return send(res, 200, { productId: id, status: 'rejected' });
    }

    const type = cleanText(body.commissionType, 20);
    const amount = numberValue(body.commissionAmount, 'Distributor commission', 0.01);
    if (!['fixed', 'percent'].includes(type) || (type === 'percent' && amount >= 100)) {
      return send(res, 400, { error: 'Commission must be a positive fixed amount or a percentage below 100%.' });
    }
    const commissionRule = { type, amount };
    const minimumSellingPrice = minimumRetailForCommission(product.supplierPrice, commissionRule);
    if (minimumSellingPrice > Number(product.suggestedRetailPrice)) {
      return send(res, 400, { error: 'This commission is too high for the suggested retail price. Lower the commission or revise the supplier prices first.' });
    }
    await ref.update({
      status: 'approved', isActive: true, commissionRule,
      minRetailPrice: Math.max(Number(product.minRetailPrice), minimumSellingPrice),
      reviewedBy: admin.uid, reviewedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    return send(res, 200, { productId: id, status: 'approved', commissionRule, minimumSellingPrice });
  } catch (error) {
    return send(res, error.statusCode || 500, { error: error.message || 'Product review failed.' });
  }
}
