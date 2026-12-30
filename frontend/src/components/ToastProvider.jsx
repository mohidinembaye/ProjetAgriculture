import React, { createContext, useContext } from 'react';

const ToastContext = createContext(null);

const NOOP = () => null;

const SILENT_TOAST_API = {
  success: NOOP,
  info: NOOP,
  warning: NOOP,
  error: NOOP,
  apiError: NOOP,
  dismiss: NOOP
};

export function ToastProvider({ children }) {
  return (
    <ToastContext.Provider value={SILENT_TOAST_API}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext) || SILENT_TOAST_API;
}
