import PaystackPop from '@paystack/inline-js';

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

    if (options.accessCode) {
      popup.resumeTransaction(options.accessCode, {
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
      });
    } else if (options.publicKey) {
      popup.newTransaction({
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
      });
    } else {
      throw new Error('Neither accessCode nor publicKey was provided to open Paystack popup.');
    }
  } catch (err: any) {
    if (options.onError) {
      options.onError(err instanceof Error ? err : new Error(String(err)));
    }
  }
};
