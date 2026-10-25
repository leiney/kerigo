import PaystackPop from '@paystack/inline-js';
import { transactionApi, productApi } from '../../lib/api';

export interface PaystackInlineOptions {
  publicKey?: string;
  accessCode?: string;
  reference: string;
  email: string;
  amount: number;
  currency?: string;
  onSuccess: (response: { reference: string; [key: string]: any }) => void;
  onClose?: () => void;
  onError?: (error: Error) => void;
}

export const openPaystackPopup = async (options: PaystackInlineOptions): Promise<void> => {
  try {
    const popup = new PaystackPop();

    const transactionConfig: any = {
      key: options.publicKey,
      email: options.email,
      amount: Math.round(options.amount * 100),
      ref: options.reference,
      currency: options.currency || 'KES',
      onSuccess: (response: any) => {
        options.onSuccess(response || { reference: options.reference });
      },
      onCancel: () => {
        if (options.onClose) {
          options.onClose();
        }
      },
      onError: (err: any) => {
        if (options.onError) {
          options.onError(err instanceof Error ? err : new Error(err?.message || String(err)));
        }
      },
    };

    if (options.accessCode) {
      transactionConfig.accessCode = options.accessCode;
    }

    popup.newTransaction(transactionConfig);
  } catch (err: any) {
    if (options.onError) {
      options.onError(err instanceof Error ? err : new Error(String(err)));
    }
  }
};

export interface RetryOrderPaystackPaymentParams {
  order: any;
  user?: any;
  onSuccess: (receiptNo: string, verifyRes: any) => Promise<void> | void;
  onClose?: () => void;
  onError?: (err: Error) => void;
}

export const retryOrderPaystackPayment = async ({
  order,
  user,
  onSuccess,
  onClose,
  onError,
}: RetryOrderPaystackPaymentParams): Promise<void> => {
  try {
    const lookupId = String(
      order.orderID || order.id || order.orderNo || order.reference || ''
    ).trim();

    // Fetch full order details if needed to guarantee populated item names, prices, and shipping charges
    let fullOrder = order;
    if (lookupId) {
      try {
        const freshDetails = await productApi.getOrderDetails(lookupId);
        if (freshDetails && typeof freshDetails === 'object') {
          fullOrder = { ...order, ...freshDetails };
        }
      } catch (fetchErr) {
        console.warn('Could not fetch latest order details for payment retry:', fetchErr);
      }
    }

    const orderNo = String(
      fullOrder.orderNo || fullOrder.reference || fullOrder.orderID || fullOrder.id || lookupId || ''
    ).trim();

    if (!orderNo) {
      throw new Error('Order number is missing.');
    }

    const orderTotal = Math.round(
      Number(
        fullOrder.total ??
        fullOrder.summary?.total ??
        fullOrder.amount ??
        fullOrder.subTotal ??
        order.total ??
        0
      ) * 100
    ) / 100;

    if (!orderTotal || isNaN(orderTotal) || orderTotal <= 0) {
      throw new Error('Invalid order total.');
    }

    const customerName = String(
      fullOrder.customer?.name ||
      fullOrder.customer?.fullName ||
      fullOrder.extraData?.customer?.name ||
      fullOrder.extraData?.customer?.fullName ||
      user?.fullName ||
      user?.name ||
      'Customer'
    ).trim();

    // Phone number must be a string for backend validation
    const rawPhone =
      fullOrder.extraData?.paymentInfo?.phoneNo ||
      fullOrder.extraData?.customer?.phoneNo ||
      fullOrder.customer?.phoneNo ||
      fullOrder.customer?.phone ||
      user?.phoneNo ||
      user?.phone ||
      '';
    const customerPhone = String(rawPhone || '').trim();

    const customerEmail = String(
      fullOrder.customer?.email ||
      fullOrder.extraData?.customer?.email ||
      user?.email ||
      (customerPhone ? `${customerPhone.replace(/[^0-9]/g, '')}@kerigo.ke` : 'customer@kerigo.ke')
    ).trim();

    const shippingCharges = Math.round(
      Number(
        fullOrder.shippingCharges ??
        fullOrder.summary?.deliveryFee ??
        fullOrder.summary?.shippingFee ??
        fullOrder.deliveryFee ??
        fullOrder.shippingFee ??
        fullOrder.extraData?.shippingCharges ??
        fullOrder.extraData?.deliveryFee ??
        fullOrder.extraData?.shippingInfo?.charges ??
        0
      ) * 100
    ) / 100;

    const rawItems: any[] = fullOrder.items || fullOrder.orderItems || [];
    let items = rawItems
      .map((item: any) => {
        const qty = Math.max(1, Number(item.quantity || 1));
        const rawName = String(
          item.name ||
          item.product?.name ||
          item.variant?.name ||
          item.title ||
          item.productName ||
          'Order item'
        ).trim();
        const name = qty > 1 && !rawName.startsWith(`${qty}x`) ? `${qty}x ${rawName}` : rawName;
        const unitPrice = Number(item.variant?.price ?? item.price ?? item.unitPrice ?? 0);
        const linePrice = Math.round(Number(item.totalPrice ?? (unitPrice * qty)) * 100) / 100;
        return { name, price: linePrice };
      })
      .filter((item) => item.name);

    const itemsPriceSum = items.reduce((sum, item) => sum + item.price, 0);

    // If item prices are 0 or missing, allocate (orderTotal - shippingCharges) so item price is never 0
    if (items.length > 0 && itemsPriceSum === 0) {
      const remainingForItems = Math.max(0, Math.round((orderTotal - shippingCharges) * 100) / 100);
      if (items.length === 1) {
        items[0].price = remainingForItems;
      } else {
        const perItem = Math.round((remainingForItems / items.length) * 100) / 100;
        items = items.map((item, idx) => ({
          ...item,
          price:
            idx === items.length - 1
              ? Math.round((remainingForItems - perItem * (items.length - 1)) * 100) / 100
              : perItem,
        }));
      }
    } else if (items.length === 0) {
      const remainingForItems = Math.max(0, Math.round((orderTotal - shippingCharges) * 100) / 100);
      items = [{ name: `Order #${orderNo}`, price: remainingForItems }];
    }

    // Include shipping charges as a separate line item if present
    if (shippingCharges > 0) {
      items.push({
        name: 'Shipping Fee',
        price: shippingCharges,
      });
    }

    const paymentData = {
      currency: 'KES',
      callbackURL: window.location.origin + '/customer/orders',
      paymentMethod: 'paystack',
      customerInfo: {
        name: customerName,
        phoneNo: customerPhone,
        email: customerEmail,
        country: fullOrder.extraData?.location?.country || 'Kenya',
      },
      transactionInfo: {
        amount: orderTotal,
        items,
        accountReference: orderNo,
        digitalTransactionType: 'order',
      },
    };

    console.log('Initiating Paystack payment with payload:', paymentData);
    const initPaymentRes = await transactionApi.initiate(paymentData);
    console.log('Payment initialized:', initPaymentRes);

    const info = initPaymentRes?.info || (initPaymentRes as any)?.data || initPaymentRes || {};
    const accessCode = info.accessCode || info.access_code;
    const publicKey = info.publicKey || info.public_key || info.key;
    const initReference = info.reference || info.ref || orderNo;
    const payEmail = info.email || customerEmail;

    if (accessCode || publicKey) {
      await openPaystackPopup({
        publicKey,
        accessCode,
        reference: initReference,
        email: payEmail,
        amount: orderTotal,
        currency: 'KES',
        onSuccess: async (paystackCallbackRes) => {
          const receiptNo = paystackCallbackRes?.reference || initReference;
          try {
            const verifyRes = await transactionApi.verify(receiptNo);
            console.log('Transaction verified:', verifyRes);
            await onSuccess(receiptNo, verifyRes);
          } catch (verifyErr: any) {
            console.error('Payment verification failed:', verifyErr);
            if (onError) {
              onError(
                verifyErr instanceof Error
                  ? verifyErr
                  : new Error(verifyErr?.message || 'Payment verification failed')
              );
            }
          }
        },
        onClose: () => {
          if (onClose) onClose();
        },
        onError: (err) => {
          console.error('Paystack popup error:', err);
          if (onError) onError(err);
        },
      });
    } else {
      throw new Error('Payment access credentials were not returned by payment service.');
    }
  } catch (err: any) {
    const backendMsg =
      err?.response?.data?.error?.message ||
      err?.response?.data?.message;
    const details =
      err?.response?.data?.error?.details ||
      err?.response?.data?.details;

    let message = backendMsg || err?.message || String(err);
    if (Array.isArray(details) && details.length > 0) {
      const detailStr = details
        .map((d: any) => `${d.path ? d.path + ': ' : ''}${d.message}`)
        .join(', ');
      message = `${message} (${detailStr})`;
    }

    console.error('Payment initiation error:', err);
    if (onError) {
      onError(new Error(message));
    }
  }
};
