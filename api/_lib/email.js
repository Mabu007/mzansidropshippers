import { Resend } from 'resend';

export async function sendOrderEmails({ orderId, order, supplierEmail }) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    return { skipped: true, reason: 'Resend is not configured.' };
  }
  const resend = new Resend(process.env.RESEND_API_KEY);
  const reference = order.paymentId || orderId;
  const lines = (order.items || []).map(item =>
    String(item.quantity) + ' × ' + item.productName + ' — R' + Number(item.lineTotal).toFixed(2)
  ).join('\n');
  const customerText = [
    'Hi ' + (order.customer?.firstName || 'there') + ',',
    '',
    'We have received your payment for order ' + reference + '.',
    'Store: ' + (order.storeSlug || 'MzansiDropshippers store'),
    '',
    lines,
    '',
    'Total paid: R' + Number(order.total).toFixed(2),
    '',
    'The supplier will now prepare your order. We will send another update when fulfilment progresses.',
    'Thank you for supporting local businesses.'
  ].join('\n');
  const messages = [{
    from: process.env.EMAIL_FROM,
    to: [order.customer.email],
    subject: 'Payment received — order ' + reference,
    text: customerText
  }];
  if (supplierEmail) messages.push({
    from: process.env.EMAIL_FROM,
    to: [supplierEmail],
    subject: 'New paid order — ' + reference,
    text: 'A customer has paid for order ' + reference + '.\n\n' + lines +
      '\n\nOrder total: R' + Number(order.total).toFixed(2) +
      '\nPlease sign in to MzansiDropshippers to review and update fulfilment.'
  });
  return Promise.allSettled(messages.map(message => resend.emails.send(message)));
}
