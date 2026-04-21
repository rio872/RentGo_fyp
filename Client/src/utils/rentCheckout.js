const RENT_CHECKOUT_KEY = "rentCheckoutContext";

export const getStoredRentCheckout = () => {
  try {
    const value = sessionStorage.getItem(RENT_CHECKOUT_KEY);
    return value ? JSON.parse(value) : null;
  } catch (_error) {
    return null;
  }
};

export const setStoredRentCheckout = (value) => {
  sessionStorage.setItem(RENT_CHECKOUT_KEY, JSON.stringify(value));
};

export const clearStoredRentCheckout = () => {
  sessionStorage.removeItem(RENT_CHECKOUT_KEY);
};
