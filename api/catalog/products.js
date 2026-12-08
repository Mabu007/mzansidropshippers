import { db, FieldValue } from '../_lib/firebase-admin.js';
import { requireUser, requireRole } from '../_lib/auth.js';
import { readJson, cleanText, numberValue, send, methodNotAllowed } from '../_lib/http.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const user = await requireUser(req);
      requireRole(user, ['distributor', 'admin']);
      const snapshot = await db.collection('products')
        .where('status', '==', 'approved').where('isActive', '==', true).limit(100).get();
      return send(res, 200, { products: snapshot.docs.map(doc => {
        const product = doc.data();
        return {
          id: doc.id, name: product.name, category: product.category,
          description: product.description, images: product.images || [],
          supplierPrice: product.supplierPrice,
          suggestedRetailPrice: product.suggestedRetailPrice,
          minRetailPrice: product.minRetailPrice,
          stock: product.stock,
          commissionRule: product.commissionRule || { type: 'fixed', amount: 0 }
        };
      }) });
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);

    const user = await requireUser(req);
    requireRole(user, ['supplier', 'admin']);
    const body = readJson(req);
    const name = cleanText(body.name, 100);
    const sku = cleanText(body.sku, 60);
    const category = cleanText(body.category, 60);
    const description = cleanText(body.description, 2000);
    const supplierPrice = numberValue(body.supplierPrice, 'Supplier price', 0.01);
    const suggestedRetailPrice = numberValue(body.suggestedRetailPrice, 'Suggested retail price', 0.01);
    const minRetailPrice = numberValue(body.minRetailPrice, 'Minimum selling price', 0.01);
    const commissionType = cleanText(body.commissionType || 'fixed', 20);
    const commissionAmount = numberValue(body.commissionAmount ?? 0, 'Proposed commission', 0);
    const stock = Number(body.stock);

    if (!name || !sku || !category || !description) return send(res, 400, { error: 'Complete all required product fields.' });
    if (!Number.isInteger(stock) || stock < 0) return send(res, 400, { error: 'Stock must be a whole number greater than or equal to zero.' });
    if (minRetailPrice < supplierPrice || suggestedRetailPrice < minRetailPrice) {
      return send(res, 400, { error: 'Prices must satisfy supplier price ≤ minimum selling price ≤ suggested retail price.' });
    }
    if (!['fixed', 'percent'].includes(commissionType) || (commissionType === 'percent' && commissionAmount >= 100)) {
      return send(res, 400, { error: 'Commission must be fixed or a percentage below 100%.' });
    }

    const supplierSnapshot = await db.collection('suppliers').where('ownerUid', '==', user.uid).limit(1).get();
    if (user.role === 'supplier' && supplierSnapshot.empty) {
      return send(res, 403, { error: 'Your supplier business must be approved before listing products.' });
    }
    const supplierId = user.role === 'admin' ? cleanText(body.supplierId, 100) : supplierSnapshot.docs[0].id;
    if (!supplierId) return send(res, 400, { error: 'Supplier profile is required.' });

    const ref = db.collection('products').doc();
    await ref.create({
      supplierId, sku, name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      description, category, brand: cleanText(body.brand, 80),
      images: Array.isArray(body.images) ? body.images.filter(value => typeof value === 'string' && value.startsWith('https://')).slice(0, 8) : [],
      supplierPrice, suggestedRetailPrice, minRetailPrice,
      proposedCommissionRule: { type: commissionType, amount: commissionAmount },
      commissionRule: { type: 'fixed', amount: 0 },
      stock, currency: 'ZAR', status: 'pending_approval', isActive: false,
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    return send(res, 201, { product: { id: ref.id, name, status: 'pending_approval' } });
  } catch (error) {
    return send(res, error.statusCode || 400, { error: error.message || 'Could not process product request.' });
  }
}
