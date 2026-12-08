import { db, FieldValue } from '../_lib/firebase-admin.js';
import { requireUser, requireRole } from '../_lib/auth.js';
import { readJson, cleanText, numberValue, send, methodNotAllowed } from '../_lib/http.js';
import { calculateDistribution } from '../_lib/pricing.js';

export default async function handler(req, res) {
  try {
    const user = await requireUser(req);
    requireRole(user, ['distributor', 'admin']);
    if (req.method === 'GET') {
      const storeId = cleanText(req.query?.storeId, 100);
      const store = await db.collection('stores').doc(storeId).get();
      if (!store.exists) return send(res, 404, { error: 'Store not found.' });
      if (user.role !== 'admin' && store.data().ownerUid !== user.uid) return send(res, 403, { error: 'You do not own this store.' });
      const snapshot = await db.collection('storeProducts').where('storeId', '==', storeId).get();
      return send(res, 200, { products: snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);

    const body = readJson(req);
    const storeId = cleanText(body.storeId, 100);
    const productId = cleanText(body.productId, 100);
    const retailPrice = numberValue(body.retailPrice, 'Retail price', 0.01);
    const storeDoc = await db.collection('stores').doc(storeId).get();
    const productDoc = await db.collection('products').doc(productId).get();
    if (!storeDoc.exists || !productDoc.exists) return send(res, 404, { error: 'Store or product not found.' });
    const store = storeDoc.data();
    const product = productDoc.data();
    if (user.role !== 'admin' && store.ownerUid !== user.uid) return send(res, 403, { error: 'You do not own this store.' });
    if (product.status !== 'approved' || product.isActive !== true) return send(res, 409, { error: 'This product is not approved for distribution.' });
    try {
      calculateDistribution({
        supplierPrice: product.supplierPrice,
        sellingPrice: retailPrice,
        minimumSellingPrice: product.minRetailPrice,
        commissionRule: product.commissionRule
      });
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
    const id = storeId + '_' + productId;
    await db.collection('storeProducts').doc(id).set({
      storeId, productId, supplierId: product.supplierId,
      distributorUid: store.ownerUid, retailPrice,
      storeTitle: cleanText(body.storeTitle, 100) || product.name,
      storeDescription: cleanText(body.storeDescription, 1000),
      isActive: true, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    return send(res, 201, { message: 'Product added to your store.' });
  } catch (error) {
    return send(res, error.statusCode || 400, { error: error.message || 'Could not update store catalogue.' });
  }
}
