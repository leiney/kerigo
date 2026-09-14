import PaystackPop from '@paystack/inline-js';
import { transactionApi } from '../../lib/api';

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
    const orderNo = String(order.orderNo || order.reference || order.id || order.orderID || '');
    if (!orderNo) {
      throw new Error('Order number is missing.');
    }

    const orderTotal = Number(
      order.summary?.total ?? order.total ?? order.subTotal ?? order.amount ?? 0
    );
    if (!orderTotal || isNaN(orderTotal)) {
      throw new Error('Invalid order total.');
    }

    const customerName =
      order.customer?.name ||
      order.customer?.fullName ||
      order.extraData?.customer?.name ||
      user?.fullName ||
      'Customer';

    const customerPhone =
      order.extraData?.paymentInfo?.phoneNo ||
      order.extraData?.customer?.phoneNo ||
      order.customer?.phoneNo ||
      user?.phoneNo ||
      '';

    const customerEmail =
      order.customer?.email ||
      order.extraData?.customer?.email ||
      user?.email ||
      (customerPhone ? `${customerPhone}@kerigo.ke` : 'customer@kerigo.ke');

    const rawItems: any[] = order.items || order.orderItems || [];
    const items = rawItems.map((item: any) => ({
      name: String(item.name || item.variant?.name || 'Order item'),
      price: Number(item.price || item.variant?.price || 0),
    }));

    const paymentData = {
      currency: 'KES',
      callbackURL: window.location.origin + '/customer/orders',
      paymentMethod: 'paystack',
      customerInfo: {
        name: customerName,
        phoneNo: customerPhone,
        email: customerEmail,
        country: order.extraData?.location?.country || 'Kenya',
      },
      transactionInfo: {
        amount: Math.round(orderTotal * 100) / 100,
        items: items.length > 0 ? items : [{ name: `Order #${orderNo}`, price: orderTotal }],
        accountReference: orderNo,
        digitalTransactionType: 'order',
      },
    };

    const initPaymentRes = await transactionApi.initiate(paymentData);
    console.log('Retry payment initialized:', initPaymentRes);

    const info = initPaymentRes?.info || (initPaymentRes as any)?.data || initPaymentRes || {};
    const accessCode = info.accessCode || info.access_code;
    const publicKey = info.publicKey || info.public_key || info.key;
    const initReference = info.reference || info.ref || orderNo;
    const payEmail = info.email || customerEmail;

    if (!accessCode && !publicKey) {
      throw new Error('Payment access credentials were not returned by payment service.');
    }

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
          await onSuccess(receiptNo, verifyRes);
        } catch (verifyErr: any) {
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
        if (onError) onError(err);
      },
    });
  } catch (err: any) {
    if (onError) {
      onError(err instanceof Error ? err : new Error(err?.message || String(err)));
    } else {
      console.error('retryOrderPaystackPayment error:', err);
    }
  }
};
